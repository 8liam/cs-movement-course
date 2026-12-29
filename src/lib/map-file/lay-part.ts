import { cos, sin } from '@unsurf/cs-movement';
import { boundsOf, boxCorners, convexFromPoints, convexFromSides, sortCorners } from '../geometry/convex';
import { FULL_TURN } from '../geometry/geometry.config';
import type { Box, Convex, Point, QuarterTurns } from '../geometry/geometry.types';
import { turnOf, turnPoint, turnerOf } from '../geometry/turn';
import { countPieces, layRamp, rampPieces } from '../room/ramp';
import type { BuiltSolid, LaidParts } from '../room/room.types';
import { DEFAULTS } from './map-file.config';
import type { MapPart, PartOf, RampPart, Rise } from './map-file.types';
import { holeEdges, wallSize } from './part-checks';

/** Quarter turns that carry something that rises to the north to the side it rises to, and those that carry it back. */
const RISE_TURNS = { north: 0, west: 1, south: 2, east: 3 } as const satisfies Record<Rise, QuarterTurns>;
const NORTH_TURNS = { north: 0, west: 3, south: 2, east: 1 } as const satisfies Record<Rise, QuarterTurns>;

function middleOf({ min, max }: Box): Point {
  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
}

/** Turns points to the left around an upright line through the middle. */
function turned(points: readonly Point[], [x, , z]: Point, yaw = 0): readonly Point[] {
  if (yaw === 0) return points;
  const turn = turnerOf(yaw);
  return points.map((point) => {
    const [across, y, along] = turn([point[0] - x, point[1], point[2] - z]);
    return [x + across, y, z + along];
  });
}

/** Cuts something that rises along the way to the north out of a box, for a box that rises to any side. */
function rising(box: Box, rise: Rise, cut: (north: Box) => readonly (readonly Point[])[]): readonly (readonly Point[])[] {
  if (rise === 'north') return cut(box);
  const north = boundsOf(boxCorners(box).map((corner) => turnPoint(corner, NORTH_TURNS[rise])));
  return cut(north).map((points) => points.map((point) => turnPoint(point, RISE_TURNS[rise])));
}

function wedgeCorners({ min, max }: Box, low: number): Point[] {
  /** Both ends of an edge that goes across. */
  const edge = (y: number, z: number): Point[] => [[min[0], y, z], [max[0], y, z]];
  const [bottom, top] = [min[1], max[1]];
  return [...edge(bottom, min[2]), ...edge(bottom, max[2]), ...edge(top, min[2]), ...(low === 0 ? [] : edge(bottom + low, max[2]))];
}

/** Each step stands on the bottom, so there is nothing to get stuck under. */
function stepBoxes({ min, max }: Box, steps: number): Box[] {
  const [length, height] = [max[2] - min[2], max[1] - min[1]];
  const edge = (index: number): number => (index === steps ? min[2] : max[2] - (length * index) / steps);
  return Array.from({ length: steps }, (_, index): Box => ({
    min: [min[0], min[1], edge(index + 1)],
    max: [max[0], index === steps - 1 ? max[1] : min[1] + (height * (index + 1)) / steps, edge(index)],
  }));
}

/** The wall beside, under and over its hole. A hole that reaches an edge leaves nothing there. */
function windowBoxes(window: PartOf<'window'>): Box[] {
  const { min, max } = window;
  const { isAlongX } = wallSize(window);
  const hole = holeEdges(window);
  const [start, bottom] = [isAlongX ? min[0] : min[2], min[1]];
  const piece = (from: number, to: number, low: number, high: number): Box =>
    isAlongX ? { min: [from, low, min[2]], max: [to, high, max[2]] } : { min: [min[0], low, from], max: [max[0], high, to] };
  const [end, top] = [isAlongX ? max[0] : max[2], max[1]];
  const left = hole.reaches.min[0] ? start : start + hole.min[0];
  const right = hole.reaches.max[0] ? end : start + hole.max[0];
  const low = bottom + hole.min[1];
  const high = bottom + hole.max[1];
  return [
    ...(hole.reaches.min[0] ? [] : [piece(start, left, bottom, top)]),
    ...(hole.reaches.max[0] ? [] : [piece(right, end, bottom, top)]),
    ...(hole.reaches.min[1] ? [] : [piece(left, right, bottom, low)]),
    ...(hole.reaches.max[1] ? [] : [piece(left, right, high, top)]),
  ];
}

/** One flat side looks along the yaw. */
function columnConvex({ at: [x, y, z], radius, height, sides, yaw = 0 }: PartOf<'column'>): Convex {
  const ring = (level: number): Point[] =>
    Array.from({ length: sides }, (_, index) => {
      const angle = ((yaw + ((index + 0.5) * FULL_TURN) / sides) * Math.PI * 2) / FULL_TURN;
      return [x - sin(angle) * radius, level, z - cos(angle) * radius];
    });
  const [foot, top] = [ring(y), ring(y + height)];
  const walls = foot.map((corner, index): Point[] => {
    const next = (index + 1) % sides;
    return [corner, foot[next] ?? corner, top[next] ?? corner, top[index] ?? corner];
  });
  return convexFromSides([...foot, ...top], [top, foot.toReversed(), ...walls]);
}

/** Where a booster pushes: the way it looks, one unit long. */
export function pushOf({ yaw = 0, pitch = 0 }: Pick<PartOf<'booster'>, 'yaw' | 'pitch'>): Point {
  const [level, up] = turnOf(pitch);
  return turnerOf(yaw)([0, up, -level]);
}

function ridgeOf(part: RampPart): ReturnType<typeof layRamp>['ramp'] {
  return layRamp({ at: part.at, yaw: part.yaw ?? 0 }, part).ramp;
}

/** The ridge of a ramp, from its start to its end, as the points where its straight pieces meet. */
export function rampRidge(part: RampPart): readonly Point[] {
  return ridgeOf(part).ridge;
}

/** How many solids a part is made of, without laying it out. */
export function countSolids(part: MapPart): number {
  switch (part.type) {
    case 'ramp':
      return countPieces(part);
    case 'stairs':
      return part.steps;
    case 'window':
      return windowBoxes(part).length;
    case 'ladder':
    case 'water':
    case 'booster':
      return 0;
    default:
      return 1;
  }
}

/** The convex pieces of a part that is spanned by corners. */
function piecesOf(part: Exclude<MapPart, RampPart | PartOf<'column'>>): readonly Convex[] {
  const build = (box: Box, pieces: readonly (readonly Point[])[]): Convex[] =>
    pieces.map((points) => convexFromPoints(turned(points, middleOf(box), part.yaw)));
  switch (part.type) {
    case 'hull':
      return build(boundsOf(part.points), [sortCorners(part.points)]);
    case 'wedge':
      return build(part, rising(part, part.rise, (box) => [wedgeCorners(box, part.low ?? 0)]));
    case 'stairs':
      return build(part, rising(part, part.rise, (box) => stepBoxes(box, part.steps).map(boxCorners)));
    case 'window':
      return build(part, windowBoxes(part).map(boxCorners));
    default:
      return build(part, [boxCorners(part)]);
  }
}

/** Lays out one part on its own. It comes out the same as in the whole map. */
export function layPart(part: MapPart): LaidParts {
  const partId = part.id;
  const nothing: LaidParts = { solids: [], ladders: [], water: [], platforms: [], boosters: [] };
  if (part.type === 'ladder') return { ...nothing, ladders: piecesOf(part).map((piece) => ({ ...piece, partId })) };
  if (part.type === 'water') return { ...nothing, water: piecesOf(part).map((piece) => ({ ...piece, partId })) };
  if (part.type === 'booster') {
    const push = pushOf(part);
    return { ...nothing, boosters: piecesOf(part).map((piece) => ({ ...piece, partId, push, speed: part.speed })) };
  }
  const look = { surface: part.surface ?? DEFAULTS.surface, partId };
  if (part.type === 'ramp') {
    const solids = rampPieces(ridgeOf(part)).map(({ points, ruling }): BuiltSolid => ({ ...convexFromPoints(points), ruling, ...look }));
    return { ...nothing, solids };
  }
  if (part.type === 'platform') {
    const { travel, seconds, wait = 0, offset = 0 } = part;
    return { ...nothing, platforms: piecesOf(part).map((piece) => ({ ...piece, ...look, travel, seconds, wait, offset })) };
  }
  const pieces = part.type === 'column' ? [columnConvex(part)] : piecesOf(part);
  return { ...nothing, solids: pieces.map((piece): BuiltSolid => ({ ...piece, ...look })) };
}
