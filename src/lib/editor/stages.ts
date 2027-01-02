import { HULL_HALF_WIDTH, HULL_STAND_HEIGHT, STANDABLE_NORMAL, World, bodyOf, vec3 } from '@unsurf/cs-movement';
import type { PlayerBody } from '@unsurf/cs-movement';
import type { Box, Point } from '../geometry/geometry.types';
import { movementOf } from '../map-file/lay-map';
import type { MapFile, MapSpawn, StageZone } from '../map-file/map-file.types';
import { SPAWN_LIFT } from '../sandbox/sandbox.config';
import { laidPart, middleOf } from './bounds';
import { FIRST_STAGE } from './editor.config';
import type { Thing } from './editor.types';
import { snap, tidy } from './exact';
import { SPAWN_DROP, SPAWN_SPOTS, SPAWN_STEP, SPAWN_TURN } from './stages.config';
import { plainYaw } from './turn-thing';

const DEGREES = 180 / Math.PI;

export interface NumberedStage {
  /** 2 for the first one in the file. */
  readonly number: number;
  readonly zone: StageZone;
}

/** The stages in the order they are played, without the first: that one begins at the spawn of the map. */
export function stagesOf(map: MapFile): readonly NumberedStage[] {
  return map.zones.flatMap((zone) => (zone.type === 'stage' ? [zone] : [])).map((zone, index) => ({ number: index + FIRST_STAGE, zone }));
}

/** The id of the stage that is selected, by its box or its spawn. Null when that is not what is selected. */
export function stageOf([first, ...others]: readonly Thing[]): string | null {
  if (first === undefined || others.length > 0) return null;
  if (first.kind === 'spawn') return first.stage?.id ?? null;
  return first.kind === 'zone' && first.item.type === 'stage' ? first.item.id : null;
}

/** Lets a stage be played earlier or later. All other zones stay where they are in the file. */
export function moveStage(map: MapFile, id: string, by: number): MapFile {
  const stages = stagesOf(map).map(({ zone }) => zone);
  const from = stages.findIndex((zone) => zone.id === id);
  const stage = stages[from];
  if (stage === undefined) return map;
  const to = Math.max(0, Math.min(stages.length - 1, from + by));
  if (to === from) return map;
  const order = stages.toSpliced(from, 1).toSpliced(to, 0, stage);
  let next = 0;
  return { ...map, zones: map.zones.map((zone) => (zone.type === 'stage' ? (order[next++] ?? zone) : zone)) };
}

/** The physics of what is in or right under a box. Quick, because the rest of the map is not in it. */
function worldAround(map: MapFile, { min, max }: Box): World {
  const world = new World();
  for (const part of map.parts) {
    const { laid, bounds } = laidPart(part);
    const isNear = ([0, 1, 2] as const).every((axis) => bounds.min[axis] <= max[axis] + HULL_STAND_HEIGHT && bounds.max[axis] >= min[axis] - HULL_STAND_HEIGHT);
    if (isNear) world.solids.push(...laid.solids.map(({ brush }) => brush));
  }
  return world;
}

/** Where someone stands who comes down at x and z in a box. Null when there is no floor or no room. */
function floorIn(world: World, { mins, standMaxs }: PlayerBody, { min, max }: Box, x: number, z: number): Point | null {
  // From the top of the box, or from its bottom where the top is inside of something.
  for (const y of [max[1], min[1] + SPAWN_LIFT]) {
    const feet = vec3(x, y, z);
    if (!world.isPositionFree(feet, mins, standMaxs)) continue;
    const { fraction, normal, endPos } = world.trace(feet, vec3(x, min[1] - SPAWN_DROP, z), mins, standMaxs);
    if (fraction < 1 && normal !== null && normal.y >= STANDABLE_NORMAL) return [x, snap(endPos.y, SPAWN_STEP), z];
  }
  return null;
}

function spotsAlong(low: number, high: number): readonly number[] {
  const room = high - low - 2 * HULL_HALF_WIDTH;
  const middle = (low + high) / 2;
  if (room <= 0) return [middle];
  return Array.from({ length: SPAWN_SPOTS }, (_, index) => tidy(middle + room * (index / (SPAWN_SPOTS - 1) - 0.5)));
}

/** Where a player stands in a new stage: on the floor closest to its middle. Where there is none, in the middle. */
export function standIn(map: MapFile, box: Box): Point {
  const world = worldAround(map, box);
  const body = bodyOf(movementOf(map));
  const [x, , z] = middleOf(box);
  const spots = spotsAlong(box.min[0], box.max[0]).flatMap((a) => spotsAlong(box.min[2], box.max[2]).map((b) => [a, b] as const));
  const far = ([a, b]: readonly [number, number]): number => Math.hypot(a - x, b - z);
  for (const [a, b] of spots.toSorted((one, other) => far(one) - far(other))) {
    const feet = floorIn(world, body, box, a, b);
    if (feet !== null) return feet;
  }
  return [x, box.min[1], z];
}

/**
 * The way a course goes on from a new last stage: to the finish, unless that lies behind, as it does while
 * a map is still growing. Then it is away from the stage before.
 */
export function wayOn(map: MapFile, from: Point): number {
  const before = stagesOf(map).at(-1)?.zone.spawn ?? map.spawn;
  const finish = map.zones.find(({ type }) => type === 'finish');
  const away = [from[0] - before.at[0], from[2] - before.at[2]] as const;
  const goal = finish === undefined ? null : middleOf(finish);
  const on = goal === null ? null : ([goal[0] - from[0], goal[2] - from[2]] as const);
  const [x, z] = on !== null && on[0] * away[0] + on[1] * away[1] >= 0 ? on : away;
  return x === 0 && z === 0 ? before.yaw : plainYaw(snap(Math.atan2(-x, -z) * DEGREES, SPAWN_TURN));
}

/** Where a fall in a new last stage goes back to. */
export function spawnFor(map: MapFile, box: Box): MapSpawn {
  const at = standIn(map, box);
  return { at, yaw: wayOn(map, at) };
}
