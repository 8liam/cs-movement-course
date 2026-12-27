import { HULL_DUCK_HEIGHT, HULL_HALF_WIDTH, HULL_STAND_HEIGHT, STANDABLE_NORMAL, vec3 } from '@unsurf/cs-movement';
import type { Brush, World } from '@unsurf/cs-movement';
import type { Box, Convex, Point } from '../geometry/geometry.types';
import type { BuiltRoom } from '../map/map.types';
import type { BuiltVolume } from '../room/room.types';
import { SPAWN_LIFT } from '../sandbox/sandbox.config';
import { WARNING_LIMITS } from './map-file.config';
import type { MapFile, MapPart, MapSpawn, Problem } from './map-file.types';
import { problemAt } from './problems';
import { WARNING_TEXT } from './problems.config';
import { subjectOf } from './subject';

const MINS = vec3(-HULL_HALF_WIDTH, 0, -HULL_HALF_WIDTH);
const STANDING = vec3(HULL_HALF_WIDTH, HULL_STAND_HEIGHT, HULL_HALF_WIDTH);
const DUCKED = vec3(HULL_HALF_WIDTH, HULL_DUCK_HEIGHT, HULL_HALF_WIDTH);

function bendsWrong(part: MapPart): boolean {
  if (part.type !== 'ramp') return false;
  const { face, turn = 0 } = part;
  return face === 'left' ? turn > 0 : turn < 0;
}

/** Neither ground nor ramp: a player may stand on it or slide off, depending on the last digit. */
function isDoubtful({ faces }: Convex): boolean {
  const { from, to } = WARNING_LIMITS.steepness;
  return faces.some(({ normal: [x, y, z] }) => {
    if (y <= 0) return false;
    const steepness = Math.sqrt(x * x + z * z) / y;
    return steepness > from && steepness < to;
  });
}

function spawnTrouble({ world }: BuiltRoom, { at: [x, y, z] }: MapSpawn, fallsBelow: number): string | null {
  const feet = vec3(x, y + SPAWN_LIFT, z);
  if (y < fallsBelow) return WARNING_TEXT.spawnTooLow;
  if (!world.isPositionFree(feet, MINS, STANDING)) return WARNING_TEXT.spawnBlocked;
  if (world.isPointInWater(feet)) return null;
  const { fraction, normal } = world.trace(feet, vec3(x, y - WARNING_LIMITS.drop, z), MINS, STANDING);
  return fraction < 1 && normal !== null && normal.y >= STANDABLE_NORMAL ? null : WARNING_TEXT.spawnInAir;
}

function* spread(low: number, high: number): Generator<number> {
  const { zoneGrid } = WARNING_LIMITS;
  for (let index = 0; index < zoneGrid; index++) yield low + ((high - low) * (index + 0.5)) / zoneGrid;
}

/**
 * Is there room for a ducked player anywhere in a zone? A player who fits somewhere also fits pushed
 * toward the low end of each axis, up to a solid or the end of the zone, so those spots are enough to try.
 */
function hasRoom(world: World, { min, max }: Box, killY: number): boolean {
  const { gap, zoneSpots } = WARNING_LIMITS;
  const low: Point = [min[0] - HULL_HALF_WIDTH + gap, Math.max(min[1] - HULL_DUCK_HEIGHT + gap, killY), min[2] - HULL_HALF_WIDTH + gap];
  const high: Point = [max[0] + HULL_HALF_WIDTH - gap, max[1] - gap, max[2] + HULL_HALF_WIDTH - gap];
  if (low[1] > high[1]) return false;
  const isFree = (x: number, y: number, z: number): boolean => world.isPositionFree(vec3(x, y, z), MINS, DUCKED);
  for (const y of spread(low[1], high[1])) {
    for (const x of spread(low[0], high[0])) for (const z of spread(low[2], high[2])) if (isFree(x, y, z)) return true;
  }
  const near = [...world.solids, ...world.ladders].filter(
    (brush: Brush) =>
      brush.max.x > low[0] - HULL_HALF_WIDTH && brush.min.x < high[0] + HULL_HALF_WIDTH &&
      brush.max.y > low[1] && brush.min.y < high[1] + HULL_DUCK_HEIGHT &&
      brush.max.z > low[2] - HULL_HALF_WIDTH && brush.min.z < high[2] + HULL_HALF_WIDTH,
  );
  const spots = (axis: 0 | 1 | 2, edgeOf: (brush: Brush) => number, reach: number): number[] => {
    const edges = near.map((brush) => edgeOf(brush) + reach + gap).filter((value) => value > low[axis] && value < high[axis]);
    return [...new Set([low[axis], ...edges])];
  };
  const [xs, ys, zs] = [
    spots(0, ({ max: { x } }) => x, HULL_HALF_WIDTH),
    spots(1, ({ max: { y } }) => y, 0),
    spots(2, ({ max: { z } }) => z, HULL_HALF_WIDTH),
  ];
  if (xs.length * ys.length * zs.length > zoneSpots) return true;
  return ys.some((y) => xs.some((x) => zs.some((z) => isFree(x, y, z))));
}

function rounded(values: readonly number[]): string {
  // The + 0 makes a rounded negative zero the same as a plain one.
  return values.map((value) => Number(value.toFixed(WARNING_LIMITS.decimals)) + 0).join(' ');
}

function boundsText({ brush: { min, max } }: Convex): string {
  return rounded([min.x, min.y, min.z, max.x, max.y, max.z]);
}

function planesText({ brush }: Convex): string {
  return brush.planes.map(({ normal, dist }) => rounded([normal.x, normal.y, normal.z, dist])).toSorted().join(' ');
}

function partText(pieces: readonly Convex[], toText: (piece: Convex) => string): string {
  return pieces.map(toText).toSorted().join('|');
}

function groupBy<Item>(items: Iterable<Item>, keyOf: (item: Item) => string): Item[][] {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return [...groups.values()];
}

/** Groups of parts that take up exactly the same space. Most parts differ in their bounds, which is quick to tell. */
function samePlaces({ solids, ladders, water }: BuiltRoom): string[][] {
  const pieces = new Map<string, BuiltVolume[]>();
  for (const piece of [...solids, ...ladders, ...water]) {
    const { partId = '' } = piece;
    const known = pieces.get(partId);
    if (known === undefined) pieces.set(partId, [piece]);
    else known.push(piece);
  }
  return groupBy(pieces, ([, own]) => partText(own, boundsText))
    .flatMap((group) => (group.length < 2 ? [] : groupBy(group, ([, own]) => partText(own, planesText))))
    .filter((group) => group.length > 1)
    .map((group) => group.map(([partId]) => partId));
}

/** What is worth a look in a map that can be played. `room` is that map, laid out. */
export function warningsOf(map: MapFile, room: BuiltRoom): Problem[] {
  const warnings: Problem[] = [];
  const warn = (path: readonly PropertyKey[], text: string): void => {
    warnings.push(problemAt(map, path, () => text));
  };
  const { killY, lowest = killY } = room.definition;

  const spawnText = spawnTrouble(room, map.spawn, map.zones.some(({ type }) => type === 'stage') ? Math.max(killY, lowest) : killY);
  if (spawnText !== null) warn(['spawn'], spawnText);
  const doubtful = new Set(room.solids.filter(isDoubtful).map(({ partId }) => partId));
  const copies = new Map(samePlaces(room).flatMap(([first = '', ...others]) => others.map((id) => [id, first] as const)));
  for (const [index, part] of map.parts.entries()) {
    if (bendsWrong(part)) warn(['parts', index, 'turn'], WARNING_TEXT.bend(part.type === 'ramp' ? part.face : ''));
    if (doubtful.has(part.id)) warn(['parts', index], WARNING_TEXT.steepness);
    const first = copies.get(part.id);
    if (first === undefined) continue;
    const other = map.parts.findIndex(({ id }) => id === first);
    warn(['parts', index], WARNING_TEXT.samePlace(subjectOf('parts', other, map.parts[other])));
  }
  for (const [index, zone] of map.zones.entries()) {
    if (!hasRoom(room.world, zone, killY)) warn(['zones', index], WARNING_TEXT.zoneBlocked);
    if (zone.type !== 'stage') continue;
    const text = spawnTrouble(room, zone.spawn, zone.fallsBelow ?? killY);
    if (text !== null) warn(['zones', index, 'spawn'], text);
  }
  if (!map.zones.some(({ type }) => type === 'start')) warnings.push({ path: 'zones', message: WARNING_TEXT.noStart });
  if (!map.zones.some(({ type }) => type === 'finish')) warnings.push({ path: 'zones', message: WARNING_TEXT.noFinish });
  return warnings;
}
