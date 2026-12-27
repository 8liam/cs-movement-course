import type { Point } from '../geometry/geometry.types';
import type { MapFile } from '../map-file/map-file.types';
import { boundsOfAll, thingBounds } from './bounds';
import type { Axis, Thing } from './editor.types';
import { minus, plus, tidy } from './exact';
import { moveThing } from './move-thing';
import { withThings } from './things';

/** The side that things share after they are lined up: that with the lowest numbers, the middle, or the highest. */
export type LineUpSide = 'min' | 'middle' | 'max';

function along(axis: Axis, by: number): Point {
  return [axis === 0 ? by : 0, axis === 1 ? by : 0, axis === 2 ? by : 0];
}

/** Moves things along one axis until they have one side in common: the outermost there is, or the middle of all. */
export function lineUp(map: MapFile, things: readonly Thing[], axis: Axis, side: LineUpSide): MapFile {
  const all = boundsOfAll(things);
  if (all === null) return map;
  const goal = side === 'middle' ? (all.min[axis] + all.max[axis]) / 2 : all[side][axis];
  return withThings(map, things.map((thing) => {
    const { min, max } = thingBounds(thing);
    const from = side === 'middle' ? (min[axis] + max[axis]) / 2 : side === 'min' ? min[axis] : max[axis];
    const by = tidy(minus(goal, from));
    return by === 0 ? thing : moveThing(thing, along(axis, by));
  }));
}

/** Moves things along one axis until there is as much room between each two of them. The first and the last stay. */
export function spreadOut(map: MapFile, things: readonly Thing[], axis: Axis): MapFile {
  const boxes = things.map((thing) => ({ thing, box: thingBounds(thing) }))
    .toSorted((a, b) => a.box.min[axis] + a.box.max[axis] - b.box.min[axis] - b.box.max[axis]);
  const [first, last] = [boxes[0], boxes.at(-1)];
  if (first === undefined || last === undefined || boxes.length < 3) return map;
  const sizes = boxes.map(({ box }) => box.max[axis] - box.min[axis]);
  const room = (last.box.max[axis] - first.box.min[axis] - sizes.reduce((sum, size) => sum + size, 0)) / (boxes.length - 1);
  let edge = first.box.min[axis];
  return withThings(map, boxes.map(({ thing, box }, index) => {
    const goal = edge;
    edge += (sizes[index] ?? 0) + room;
    if (thing === first.thing || thing === last.thing) return thing;
    const by = tidy(plus(goal, -box.min[axis]));
    return by === 0 ? thing : moveThing(thing, along(axis, by));
  }));
}
