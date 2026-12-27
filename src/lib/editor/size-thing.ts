import { boundsOf } from '../geometry/convex';
import type { Box, Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { subtract } from '../geometry/vector';
import type { MapPart, PartOf, RampPart } from '../map-file/map-file.types';
import { wallSize } from '../map-file/part-checks';
import { SLOPE_PLACES } from './editor.config';
import type { Axis, BoxFace, Thing } from './editor.types';
import { minus, plus, plusPoint, tidy, tidyPoint } from './exact';
import { moveBox } from './move-thing';

function along(axis: Axis, by: number): Point {
  return [axis === 0 ? by : 0, axis === 1 ? by : 0, axis === 2 ? by : 0];
}

/**
 * A part turns around its middle, and the middle moves with a face. This is how far the whole part has to
 * go so that the opposite face stays where it was.
 */
function correction(yaw: number, axis: Axis, by: number): Point {
  if (yaw === 0 || axis === 1) return [0, 0, 0];
  const middle = along(axis, by / 2);
  return tidyPoint(subtract(turnerOf(yaw)(middle), middle));
}

function sizeBox<Value extends Box & { readonly yaw?: number }>(box: Value, { axis, side }: BoxFace, by: number): Value {
  const moved = { ...box, [side]: plusPoint(box[side], along(axis, by)) };
  return moveBox(moved, correction(box.yaw ?? 0, axis, by));
}

/** The hole stays where it is in the world, and one that reaches the edge that moves goes on reaching it. */
function sizeWindow(part: PartOf<'window'>, face: BoxFace, by: number): PartOf<'window'> {
  const { isAlongX, size } = wallSize(part);
  const sized = sizeBox(part, face, by);
  const index = face.axis === 1 ? 1 : 0;
  // The thin side has no hole along it.
  if (face.axis !== 1 && (face.axis === 0) !== isAlongX) return sized;
  const next = wallSize(sized).size[index];
  const { min, max } = part.hole;
  const isAtLow = face.side === 'min';
  const low = isAtLow ? (min[index] === 0 ? 0 : minus(min[index], by)) : min[index];
  const high = isAtLow ? minus(max[index], by) : max[index] === size[index] ? next : max[index];
  const put = (pair: readonly [number, number], value: number): readonly [number, number] => (index === 0 ? [value, pair[1]] : [pair[0], value]);
  return { ...sized, hole: { min: put(min, low), max: put(max, high) } };
}

/** Stretches all corners between the face that moves and the one that stays. */
function sizeHull(part: PartOf<'hull'>, { axis, side }: BoxFace, by: number): PartOf<'hull'> {
  const { min, max } = boundsOf(part.points);
  const [moving, still] = side === 'min' ? [min[axis], max[axis]] : [max[axis], min[axis]];
  const goal = plus(moving, by);
  const stretch = (value: number): number => {
    if (value === moving) return goal;
    if (value === still) return still;
    return tidy(still + ((value - still) * (goal - still)) / (moving - still));
  };
  const points = part.points.map((point): Point => [
    axis === 0 ? stretch(point[0]) : point[0],
    axis === 1 ? stretch(point[1]) : point[1],
    axis === 2 ? stretch(point[2]) : point[2],
  ]);
  const fix = correction(part.yaw ?? 0, axis, by);
  return { ...part, points: points.map((point) => plusPoint(point, fix)) };
}

function sizeColumn(part: PartOf<'column'>, { axis, side }: BoxFace, by: number): PartOf<'column'> {
  const outward = side === 'max' ? by : -by;
  if (axis === 1) {
    const height = plus(part.height, outward);
    return side === 'max' ? { ...part, height } : { ...part, height, at: plusPoint(part.at, along(1, by)) };
  }
  const shift = turnerOf(part.yaw ?? 0)(along(axis, by / 2));
  return { ...part, radius: plus(part.radius, outward / 2), at: plusPoint(part.at, tidyPoint(shift)) };
}

/** Along its own axes a ramp runs to -Z, and its right is +X. */
function sizeRamp(part: RampPart, { axis, side }: BoxFace, by: number): RampPart {
  const outward = side === 'max' ? by : -by;
  if (axis === 1) {
    const steepness = tidy((part.width * part.steepness + outward) / part.width, SLOPE_PLACES);
    return side === 'max' ? { ...part, steepness, at: plusPoint(part.at, along(1, by)) } : { ...part, steepness };
  }
  if (axis === 0) {
    const isRidden = (part.face === 'right') === (side === 'max');
    if (isRidden) return { ...part, width: plus(part.width, outward) };
    return part.back === undefined ? part : { ...part, back: plus(part.back, outward) };
  }
  const length = plus(part.length, outward);
  if (side === 'min') return { ...part, length };
  const [x, , z] = turnerOf(part.yaw ?? 0)([0, 0, by]);
  return { ...part, length, at: plusPoint(part.at, tidyPoint([x, by * part.fall, z])) };
}

function sizePart(part: MapPart, face: BoxFace, by: number): MapPart {
  switch (part.type) {
    case 'hull':
      return sizeHull(part, face, by);
    case 'column':
      return sizeColumn(part, face, by);
    case 'ramp':
      return sizeRamp(part, face, by);
    case 'window':
      return sizeWindow(part, face, by);
    default:
      return sizeBox(part, face, by);
  }
}

/**
 * Moves one side of something by so many units along its own axis, up or down that axis, and leaves the
 * opposite side where it is. Null for what has no sides. The outcome can be impossible, like a box that is
 * inside out: whoever asks checks it.
 */
export function sizeThing(thing: Thing, face: BoxFace, by: number): Thing | null {
  if (thing.kind === 'part') return { kind: 'part', item: sizePart(thing.item, face, by) };
  if (thing.kind === 'zone') return { kind: 'zone', item: sizeBox(thing.item, face, by) };
  return null;
}

/** The box whose sides can be pulled, before it is turned, and its turn. Null for what has no sides like that. */
export function boxOf(thing: Thing): { readonly box: Box; readonly yaw: number } | null {
  if (thing.kind === 'zone') return { box: thing.item, yaw: 0 };
  if (thing.kind !== 'part') return null;
  const { item } = thing;
  switch (item.type) {
    case 'ramp':
      return null;
    case 'column': {
      const { at: [x, y, z], radius, height, yaw = 0 } = item;
      return { box: { min: [x - radius, y, z - radius], max: [x + radius, y + height, z + radius] }, yaw };
    }
    case 'hull':
      return { box: boundsOf(item.points), yaw: item.yaw ?? 0 };
    default:
      return { box: item, yaw: item.yaw ?? 0 };
  }
}
