import { boundsOf, hullFaces, sortCorners } from '../geometry/convex';
import type { Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { add, average, dot, length, scale, subtract } from '../geometry/vector';
import type { MapPart, PartOf } from '../map-file/map-file.types';
import { laidPart, middleOf } from './bounds';
import type { Axis } from './editor.types';
import { plusPoint, snap, tidyPoint } from './exact';

export type HullPart = PartOf<'hull'>;

/** One flat side of a free shape, by the places of its corners in the file. */
export interface HullSide {
  readonly corners: readonly number[];
  /** Away from the shape. */
  readonly normal: Point;
  readonly middle: Point;
}

/** An edge between two sides. */
export type HullEdge = readonly [from: number, to: number];

/** A shape as it stands in the map, after its turn. */
export interface StandingHull {
  readonly corners: readonly Point[];
  readonly sides: readonly HullSide[];
  readonly edges: readonly HullEdge[];
}

/** Sides that differ by less than this are drawn and grabbed as one: a turn leaves such a difference. */
const SAME_WAY = 1e-6;
const KNOWN = new WeakMap<HullPart, StandingHull>();

/** Minus zero is written as zero in a file. */
function tidyZero([x, y, z]: Point): Point {
  return [x + 0, y + 0, z + 0];
}

/** A free shape with the corners of a block or a wedge, from before its turn. */
function hullFrom(part: PartOf<'block' | 'wedge'>): HullPart {
  const { id, name, surface, yaw, ...sizes } = part;
  const corners = laidPart({ id, ...sizes }).laid.solids.flatMap(({ faces }) => faces.flatMap(({ points }) => points));
  const points = [...new Map(corners.map((corner) => [corner.join(' '), tidyZero(corner)])).values()];
  return {
    id,
    ...(name === undefined ? {} : { name }),
    type: 'hull',
    points: sortCorners(points),
    ...(yaw === undefined ? {} : { yaw }),
    ...(surface === undefined ? {} : { surface }),
  };
}

const HULLS = new WeakMap<MapPart, HullPart>();

/**
 * The part as a free shape: a block or a wedge as the same solid, and a free shape as it is. Null for a part
 * that is not one simple solid with corners. The same part always gives the same shape.
 */
export function asHull(part: MapPart): HullPart | null {
  if (part.type === 'hull') return part;
  if (part.type !== 'block' && part.type !== 'wedge') return null;
  const shape = HULLS.get(part) ?? hullFrom(part);
  HULLS.set(part, shape);
  return shape;
}

function edgesOf(sides: readonly HullSide[]): HullEdge[] {
  const edges = new Map<string, HullEdge>();
  for (const { corners } of sides) {
    for (const [index, from] of corners.entries()) {
      const to = corners[(index + 1) % corners.length] ?? from;
      edges.set(`${Math.min(from, to)} ${Math.max(from, to)}`, [Math.min(from, to), Math.max(from, to)]);
    }
  }
  return [...edges.values()];
}

/** The corners, sides and edges of a free shape where they are in the map. */
export function standingHull(part: HullPart): StandingHull {
  const known = KNOWN.get(part);
  if (known !== undefined) return known;
  const middle = middleOf(boundsOf(part.points));
  const turn = turnerOf(part.yaw ?? 0);
  // Found before the turn, because that leaves small differences behind.
  const sides = hullFaces(sortCorners(part.points)).map(({ normal, points }): HullSide => ({
    corners: points.map((point) => part.points.indexOf(point)),
    normal: turn(normal),
    middle: add(middle, turn(subtract(average(points), middle))),
  }));
  const corners = part.yaw === undefined ? part.points : part.points.map((point) => add(middle, turn(subtract(point, middle))));
  const shape = { corners, sides, edges: edgesOf(sides) };
  KNOWN.set(part, shape);
  return shape;
}

/**
 * The shape with other corners. It turns around the middle of its box, and the middle moves with the corners.
 * So all of it is put back, and the corners that were not touched stay where they stand.
 */
function withPoints(part: HullPart, points: readonly Point[]): HullPart {
  const { yaw = 0 } = part;
  if (yaw === 0) return { ...part, points };
  const moved = subtract(middleOf(boundsOf(points)), middleOf(boundsOf(part.points)));
  const fix = tidyPoint(subtract(turnerOf(yaw)(moved), moved));
  return { ...part, points: points.map((point) => plusPoint(point, fix)) };
}

/** From a way in the map to the same way before the turn. */
function unturned(part: HullPart, by: Point): Point {
  const { yaw = 0 } = part;
  return yaw === 0 ? by : tidyPoint(turnerOf(-yaw)(by));
}

/** Moves some corners, by so much in the map. */
export function moveCorners(part: HullPart, corners: ReadonlySet<number>, by: Point): HullPart {
  const way = unturned(part, by);
  return withPoints(part, part.points.map((point, index) => (corners.has(index) ? plusPoint(point, way) : point)));
}

/** A new corner at a place in the map. It is the last one in the list. */
export function addCorner(part: HullPart, at: Point): HullPart {
  const middle = middleOf(boundsOf(part.points));
  const place = part.yaw === undefined ? at : add(middle, unturned(part, subtract(at, middle)));
  return withPoints(part, [...part.points, place]);
}

/** The shape without some of its corners. The others stay where they stand. */
export function removeCorners(part: HullPart, corners: ReadonlySet<number>): HullPart {
  return withPoints(part, part.points.filter((_, index) => !corners.has(index)));
}

/** The axis a way goes along most, and which way along it. */
export function mainWay([x, y, z]: Point): { readonly axis: Axis; readonly way: Point } {
  if (Math.abs(y) >= Math.abs(x) && Math.abs(y) >= Math.abs(z)) return { axis: 1, way: [0, y < 0 ? -1 : 1, 0] };
  return Math.abs(x) >= Math.abs(z) ? { axis: 0, way: [x < 0 ? -1 : 1, 0, 0] } : { axis: 2, way: [0, 0, z < 0 ? -1 : 1] };
}

/** Straight out of the shape at a point of it: the middle of the ways the sides there look. */
export function outward({ sides }: StandingHull, corners: readonly number[]): Point {
  const near = sides.filter((side) => corners.every((corner) => side.corners.includes(corner)));
  const sum = near.reduce<Point>((total, { normal }) => add(total, normal), [0, 0, 0]);
  const size = length(sum);
  return size < SAME_WAY ? [0, 1, 0] : scale(sum, 1 / size);
}

/** Where a new corner goes: out of the middle of these corners, on the grid, and out of the shape for sure. */
export function cornerSpot(shape: StandingHull, corners: readonly number[], grid: number): Point {
  const middle = average(shape.corners.filter((_, corner) => corners.includes(corner)));
  const out = outward(shape, corners);
  const { axis } = mainWay(out);
  const isOut = (spot: Point): boolean => shape.sides.some(({ normal, middle: on }) => dot(normal, subtract(spot, on)) > grid / 2);
  for (let steps = 1; ; steps++) {
    const wanted = add(middle, scale(out, steps * grid));
    // Sideways it stays over the middle, or the shape would lean for no reason.
    const spot: Point = [axis === 0 ? snap(wanted[0], grid) : middle[0], axis === 1 ? snap(wanted[1], grid) : middle[1], axis === 2 ? snap(wanted[2], grid) : middle[2]];
    if (isOut(spot)) return tidyPoint(spot);
  }
}

/** The side that looks up most, for a new corner when nothing is chosen. */
export function topSide({ sides }: StandingHull): readonly number[] {
  return sides.reduce<HullSide | null>((best, side) => (best === null || side.normal[1] > best.normal[1] ? side : best), null)?.corners ?? [];
}
