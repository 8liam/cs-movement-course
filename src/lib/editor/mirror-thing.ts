import { HALF_TURN } from '../geometry/geometry.config';
import type { Box, Point } from '../geometry/geometry.types';
import type { MapPart, MapSpawn, Rise } from '../map-file/map-file.types';
import { wallSize } from '../map-file/part-checks';
import type { Thing } from './editor.types';
import { minus, plus } from './exact';
import { flipHole, plainYaw, withYaw } from './turn-thing';

/** Left and right change places along X, front and back along Z. */
export type MirrorAxis = 0 | 2;

const FLIPPED = [
  { west: 'east', east: 'west', north: 'north', south: 'south' },
  null,
  { west: 'west', east: 'east', north: 'south', south: 'north' },
] as const satisfies readonly (Record<Rise, Rise> | null)[];

function mirrorPoint([x, y, z]: Point, axis: MirrorAxis, at: number): Point {
  const across = (value: number): number => minus(plus(at, at), value);
  return axis === 0 ? [across(x), y, z] : [x, y, across(z)];
}

function mirrorBox({ min, max }: Box, axis: MirrorAxis, at: number): Box {
  const [low, high] = [mirrorPoint(max, axis, at), mirrorPoint(min, axis, at)];
  return axis === 0
    ? { min: [low[0], min[1], min[2]], max: [high[0], max[1], max[2]] }
    : { min: [min[0], min[1], low[2]], max: [max[0], max[1], high[2]] };
}

/** For what looks somewhere. A box does not care which of its ends is the front, so there the sign is enough. */
function mirrorLook(yaw: number, axis: MirrorAxis): number {
  return plainYaw(axis === 0 ? -yaw : HALF_TURN - yaw);
}

function mirrorPart(part: MapPart, axis: MirrorAxis, at: number): MapPart {
  switch (part.type) {
    case 'column':
      return withYaw({ ...part, at: mirrorPoint(part.at, axis, at) }, mirrorLook(part.yaw ?? 0, axis));
    case 'ramp': {
      const mirrored = {
        ...part,
        at: mirrorPoint(part.at, axis, at),
        face: part.face === 'left' ? 'right' : 'left',
        ...(part.turn === undefined ? {} : { turn: -part.turn + 0 }),
      } as const;
      return withYaw(mirrored, mirrorLook(part.yaw ?? 0, axis));
    }
    case 'booster':
      return withYaw({ ...part, ...mirrorBox(part, axis, at) }, mirrorLook(part.yaw ?? 0, axis));
    case 'hull':
      return withYaw({ ...part, points: part.points.map((point) => mirrorPoint(point, axis, at)) }, plainYaw(-(part.yaw ?? 0)));
    default: {
      const box = withYaw({ ...part, ...mirrorBox(part, axis, at) }, plainYaw(-(part.yaw ?? 0)));
      if (box.type === 'wedge' || box.type === 'stairs') return { ...box, rise: FLIPPED[axis][box.rise] };
      if (box.type === 'platform') return { ...box, travel: mirrorPoint(box.travel, axis, 0) };
      if (box.type !== 'window') return box;
      const { isAlongX, size: [width] } = wallSize(box);
      return isAlongX === (axis === 0) ? { ...box, hole: flipHole(box.hole, width) } : box;
    }
  }
}

function mirrorSpawn(spawn: MapSpawn, axis: MirrorAxis, at: number): MapSpawn {
  return { ...spawn, at: mirrorPoint(spawn.at, axis, at), yaw: mirrorLook(spawn.yaw, axis) };
}

/** Mirrors one thing across an upright plane at `at` on an axis. Text stays readable. */
export function mirrorThing(thing: Thing, axis: MirrorAxis, at: number): Thing {
  switch (thing.kind) {
    case 'part':
      return { kind: 'part', item: mirrorPart(thing.item, axis, at) };
    case 'zone':
      return { kind: 'zone', item: { ...thing.item, ...mirrorBox(thing.item, axis, at) } };
    case 'sign': {
      const { item } = thing;
      const { align } = item;
      const mirrored = {
        ...item,
        at: mirrorPoint(item.at, axis, at),
        ...(align === 'left' ? { align: 'right' as const } : align === 'right' ? { align: 'left' as const } : {}),
      };
      return { kind: 'sign', item: withYaw(mirrored, mirrorLook(item.yaw ?? 0, axis)) };
    }
    default:
      return { ...thing, item: mirrorSpawn(thing.item, axis, at) };
  }
}
