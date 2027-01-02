import { boundsOf } from '../../src/lib/geometry/convex.ts';
import type { Box, Point } from '../../src/lib/geometry/geometry.types.ts';
import { readMap, writeMap } from '../../src/index.ts';
import type { MapFile, MapPart, MapSpawn, MapZone, Surface } from '../../src/index.ts';
import { readVmf } from './read-vmf.ts';
import { readPoint, readSolid } from './vmf-solid.ts';
import { HARMLESS_OUTPUT, NOT_SOLID, NO_DRAW, ONLY_LOOKS, PROPS, SEE_THROUGH, SOLID_ENTITIES } from './vmf.config.ts';
import type { ImportPlan, VmfNode, VmfSolid } from './vmf.types.ts';

export interface Converted {
  readonly text: string;
  /** What a player of the original would miss. */
  readonly notes: readonly string[];
}

/** There Z is up and a yaw of 0 looks along X. Here Y is up and it looks along -Z. So every yaw stays what it is. */
function turned([x, y, z]: Point): Point {
  return [0 - y, z, 0 - x];
}

function turnedBox({ min, max }: Box): Box {
  return boundsOf([turned(min), turned(max)]);
}

function solidsIn(node: VmfNode): VmfSolid[] {
  return node.children.filter(({ name }) => name === 'solid').map(readSolid);
}

/** Is the top of a solid the floor of this zone? */
function carries({ min, max }: Box, zone: Box): boolean {
  return max[1] === zone.min[1] && min[0] < zone.max[0] && max[0] > zone.min[0] && min[2] < zone.max[2] && max[2] > zone.min[2];
}

function partOf({ id, corners, isBox, materials }: VmfSolid, start: Box, finish: Box): MapPart {
  const points = corners.map(turned);
  const box = boundsOf(points);
  const surfaceOf = (): Surface | undefined => {
    if (materials.every((material) => SEE_THROUGH.test(material) || material === NO_DRAW)) return 'glass';
    if (carries(box, start)) return 'start';
    return carries(box, finish) ? 'goal' : undefined;
  };
  const surface = surfaceOf();
  const paint = surface === undefined ? {} : { surface };
  return isBox ? { id: `solid-${id}`, type: 'block', ...box, ...paint } : { id: `solid-${id}`, type: 'hull', points, ...paint };
}

function checkTrigger(entity: VmfNode, kind: string): void {
  const outputs = entity.children.filter(({ name }) => name === 'connections').flatMap(({ entries }) => entries.map(([, output]) => output));
  const isHarmless = kind === 'trigger_multiple' && outputs.every((output) => HARMLESS_OUTPUT.test(output));
  if (!isHarmless) throw new Error(`A ${kind} does something that a map here can not do: ${outputs.join(' | ')}`);
}

function resetsOf(entity: VmfNode, home: string): MapZone[] {
  const target = entity.keys.get('target');
  if (target !== home) throw new Error(`A teleport goes to "${target}" and not back to "${home}".`);
  if ((entity.keys.get('filtername') ?? '') !== '') throw new Error('A teleport has a filter.');
  return solidsIn(entity).map(({ id, corners, isBox }) => {
    if (!isBox) throw new Error(`The teleport with the solid ${id} is no box along the axes.`);
    return { id: `reset-${id}`, type: 'reset', ...boundsOf(corners.map(turned)) };
  });
}

function spawnOf(entities: readonly VmfNode[], { home, start }: ImportPlan): MapSpawn {
  const place = entities.find(({ keys }) => keys.get('classname') === 'info_teleport_destination' && keys.get('targetname') === home);
  if (place === undefined) throw new Error(`There is no place "${home}".`);
  const [x, y] = readPoint(place.keys.get('origin') ?? '');
  const [, yaw] = readPoint(place.keys.get('angles') ?? '');
  // The original lets a player drop to the floor. Here a spawn stands on it.
  return { at: turned([x, y, start.min[2]]), yaw };
}

/** Turns a VMF into the text of a map file. Anything in it that would play in another way here is an error. */
export function convertVmf(text: string, plan: ImportPlan): Converted {
  const root = readVmf(text);
  const entities = root.children.filter(({ name }) => name === 'entity');
  const world = root.children.find(({ name }) => name === 'world');
  if (world === undefined) throw new Error('There is no world in it.');
  const [start, finish] = [turnedBox(plan.start), turnedBox(plan.finish)];
  const solids = solidsIn(world);
  const resets: MapZone[] = [];
  let props = 0;
  for (const entity of entities) {
    const kind = entity.keys.get('classname') ?? '';
    if (SOLID_ENTITIES.includes(kind)) solids.push(...solidsIn(entity));
    else if (kind === 'trigger_teleport') resets.push(...resetsOf(entity, plan.home));
    else if (PROPS.test(kind)) props++;
    else if (!ONLY_LOOKS.test(kind)) checkTrigger(entity, kind);
  }
  const map: MapFile = {
    version: 1,
    title: plan.title,
    mode: 'bhop',
    author: plan.author,
    movement: 'bhop',
    spawn: spawnOf(entities, plan),
    parts: solids.filter(({ materials }) => !materials.every((material) => NOT_SOLID.test(material))).map((solid) => partOf(solid, start, finish)),
    zones: [{ id: 'start', type: 'start', ...start }, { id: 'finish', type: 'finish', ...finish }, ...resets],
    signs: [],
  };
  const written = writeMap(map);
  const reading = readMap(written);
  if (!reading.ok) throw new Error(reading.problems.map(({ message }) => message).join('\n'));
  return { text: written, notes: [...(props > 0 ? [`${props} models are left out`] : []), ...reading.warnings.map(({ message }) => message)] };
}
