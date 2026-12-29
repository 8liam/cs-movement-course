import { boundsOf } from '../geometry/convex';
import { DEGREES_PER_TURN, FULL_TURN, HALF_TURN } from '../geometry/geometry.config';
import type { Box, Point, QuarterTurns } from '../geometry/geometry.types';
import { turnPoint, turnerOf } from '../geometry/turn';
import { add, subtract } from '../geometry/vector';
import { RISES } from '../map-file/map-file.config';
import type { MapPart, MapSpawn, PartOf, Rise } from '../map-file/map-file.types';
import { wallSize } from '../map-file/part-checks';
import { middleOf } from './bounds';
import type { Thing } from './editor.types';
import { minus, plus, plusPoint, tidyPoint } from './exact';
import { moveBox } from './move-thing';

/** The sides in the order a turn to the left goes through them. */
const LEFT_ORDER = ['north', 'west', 'south', 'east'] as const satisfies readonly (typeof RISES)[number][];

/** The same direction, from just over -180 up to 180 degrees. */
export function plainYaw(yaw: number): number {
  const rest = yaw % FULL_TURN;
  if (rest > HALF_TURN) return minus(rest, FULL_TURN);
  if (rest <= -HALF_TURN) return plus(rest, FULL_TURN);
  return rest + 0;
}

/** How many quarter turns to the left this is, or null when it is something between. */
export function quartersOf(yaw: number): QuarterTurns | null {
  const turns = ((yaw / DEGREES_PER_TURN) % 4 + 4) % 4;
  return turns === 0 || turns === 1 || turns === 2 || turns === 3 ? turns : null;
}

/** Turns a point around an upright line. Quarter turns are exact. */
export function turnAbout(point: Point, pivot: Point, degrees: number): Point {
  const turned = add(pivot, turnerOf(degrees)(subtract(point, pivot)));
  return quartersOf(degrees) === null ? tidyPoint(turned) : [plus(turned[0], 0), point[1], plus(turned[2], 0)];
}

export function withYaw<Value extends { yaw?: number }>(value: Value, yaw: number): Value {
  if (yaw !== 0) return { ...value, yaw };
  const plain = { ...value };
  delete plain.yaw;
  return plain;
}

function turnBox({ min, max }: Box, pivot: Point, turns: QuarterTurns): Box {
  const corner = (point: Point): Point => {
    const [x, , z] = turnPoint(subtract(point, pivot), turns);
    return [plus(pivot[0], x), point[1], plus(pivot[2], z)];
  };
  return boundsOf([corner(min), corner(max)]);
}

function turnRise(rise: Rise, turns: QuarterTurns): Rise {
  return LEFT_ORDER[(LEFT_ORDER.indexOf(rise) + turns) % LEFT_ORDER.length] ?? rise;
}

/** Null for a wall as deep as it is wide: its hole always goes through along Z. */
function turnHole(part: PartOf<'window'>, turns: QuarterTurns): PartOf<'window'>['hole'] | null {
  const { isAlongX, size: [width] } = wallSize(part);
  if (turns % 2 === 1 && part.max[0] - part.min[0] === part.max[2] - part.min[2]) return null;
  // Whether the end the hole is measured from comes out at the other end.
  const flips = turns === 2 || turns === (isAlongX ? 1 : 3);
  return flips ? flipHole(part.hole, width) : part.hole;
}

export function flipHole({ min, max }: PartOf<'window'>['hole'], width: number): PartOf<'window'>['hole'] {
  return { min: [minus(width, max[0]), min[1]], max: [minus(width, min[0]), max[1]] };
}

/** A booster looks somewhere, so its yaw has to stay. A quarter turn of a plain box can be left out of it. */
function turnBooster(part: PartOf<'booster'>, degrees: number, pivot: Point): PartOf<'booster'> {
  const middle = middleOf(part);
  return withYaw(moveBox(part, subtract(turnAbout(middle, pivot, degrees), middle)), plainYaw(plus(part.yaw ?? 0, degrees)));
}

type BoxPart = Exclude<MapPart, PartOf<'column'> | PartOf<'ramp'> | PartOf<'booster'>>;

/** The part with quarter turns worked into its numbers instead of a yaw. Null where that can not be written. */
function bake(part: BoxPart, turns: QuarterTurns): BoxPart | null {
  if (turns === 0) return part;
  if (part.type === 'hull') {
    const pivot = middleOf(boundsOf(part.points));
    return { ...part, points: part.points.map((point) => turnAbout(point, pivot, turns * DEGREES_PER_TURN)) };
  }
  const box = turnBox(part, middleOf(part), turns);
  if (part.type === 'window') {
    const hole = turnHole(part, turns);
    return hole === null ? null : { ...part, ...box, hole };
  }
  if (part.type === 'wedge' || part.type === 'stairs') return { ...part, ...box, rise: turnRise(part.rise, turns) };
  return { ...part, ...box };
}

function middleOfPart(part: BoxPart): Point {
  return middleOf(part.type === 'hull' ? boundsOf(part.points) : part);
}

function shift(part: BoxPart, by: Point): BoxPart {
  if (part.type === 'hull') return { ...part, points: part.points.map((point) => plusPoint(point, by)) };
  return moveBox(part, by);
}

function turnBoxPart(part: BoxPart, degrees: number, pivot: Point): BoxPart {
  const yaw = plainYaw(plus(part.yaw ?? 0, degrees));
  const middle = middleOfPart(part);
  const placed = shift(part, subtract(turnAbout(middle, pivot, degrees), middle));
  // The way of a platform is written along the axes of the map, so it turns by itself.
  const moved = placed.type === 'platform' ? { ...placed, travel: turnAbout(placed.travel, [0, 0, 0], degrees) } : placed;
  const turns = quartersOf(yaw);
  const baked = turns === null ? null : bake(moved, turns);
  return baked === null ? withYaw(moved, yaw) : withYaw(baked, 0);
}

function turnSpawn(spawn: MapSpawn, degrees: number, pivot: Point): MapSpawn {
  return { ...spawn, at: turnAbout(spawn.at, pivot, degrees), yaw: plainYaw(plus(spawn.yaw, degrees)) };
}

/**
 * Turns one thing to the left around an upright line through `pivot`. A box that comes to lie along the axes
 * gets plain corners and no yaw. Zones always lie along the axes, so they only follow quarter turns and
 * otherwise just go to their new place.
 */
export function turnThing(thing: Thing, degrees: number, pivot: Point): Thing {
  if (degrees === 0) return thing;
  switch (thing.kind) {
    case 'part': {
      const { item } = thing;
      if (item.type === 'booster') return { kind: 'part', item: turnBooster(item, degrees, pivot) };
      if (item.type !== 'column' && item.type !== 'ramp') return { kind: 'part', item: turnBoxPart(item, degrees, pivot) };
      const yaw = plainYaw(plus(item.yaw ?? 0, degrees));
      return { kind: 'part', item: withYaw({ ...item, at: turnAbout(item.at, pivot, degrees) }, yaw) };
    }
    case 'zone': {
      const turns = quartersOf(degrees);
      if (turns !== null) return { kind: 'zone', item: { ...thing.item, ...turnBox(thing.item, pivot, turns) } };
      const middle = middleOf(thing.item);
      return { kind: 'zone', item: moveBox(thing.item, subtract(turnAbout(middle, pivot, degrees), middle)) };
    }
    case 'sign': {
      const { item } = thing;
      return { kind: 'sign', item: withYaw({ ...item, at: turnAbout(item.at, pivot, degrees) }, plainYaw(plus(item.yaw ?? 0, degrees))) };
    }
    default:
      return { ...thing, item: turnSpawn(thing.item, degrees, pivot) };
  }
}

/**
 * The middle to turn a box around so that whole units stay whole. Where one side is odd and the other
 * even, the true middle would put every corner on half a unit.
 */
export function pivotOf(box: Box): Point {
  const [x, y, z] = middleOf(box);
  return Number.isInteger(x + z) || !Number.isInteger((x + z) * 2) ? [x, y, z] : [x - 0.5, y, z];
}
