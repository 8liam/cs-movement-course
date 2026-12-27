import type { Convex, Point } from '../../lib/geometry/geometry.types';
import { dot, length, subtract } from '../../lib/geometry/vector';
import { turnBetween, yawOf } from '../hand/steering';
import { RIDGE, STANDABLE, STEEPEST } from './surfaces.config';
import type { SlopeWithWidth } from './surfaces.types';

/** One straight part of a ridge, with the face on its right. */
interface Part {
  readonly from: Point;
  readonly to: Point;
  readonly normal: Point;
  readonly width: number;
  readonly steepness: number;
}

const flatLength = ([ax, , az]: Point, [bx, , bz]: Point): number => Math.hypot(ax - bx, az - bz);
const isSame = (a: Point, b: Point): boolean => length(subtract(a, b)) < RIDGE.gap;

/** Steep faces of one solid that go over into each other. A twisted side is two triangles. */
function sidesOf({ faces }: Convex): { readonly normal: Point; readonly polygons: (readonly Point[])[] }[] {
  const sides: { normal: Point; polygons: (readonly Point[])[] }[] = [];
  for (const { normal, points } of faces) {
    if (normal[1] >= STANDABLE || normal[1] <= STEEPEST) continue;
    const side = sides.find((other) => dot(other.normal, normal) > RIDGE.normal);
    if (side === undefined) sides.push({ normal, polygons: [points] });
    else side.polygons.push(points);
  }
  return sides;
}

/** The upper edge of a steep side, or null when it is only the trimming of a wall. */
function partOf(normal: Point, polygons: readonly (readonly Point[])[]): Part | null {
  const edges = polygons.flatMap((points) => points.map((from, index): readonly [Point, Point] => [from, points[(index + 1) % points.length] ?? from]));
  const outline = edges.filter(([from, to]) => !edges.some(([a, b]) => isSame(a, to) && isSame(b, from)));
  const across = Math.hypot(normal[0], normal[2]);
  const [outX, outZ] = [normal[0] / across, normal[2] / across];
  const isAlong = ([from, to]: readonly [Point, Point]): boolean => {
    const way = flatLength(from, to);
    // An edge that runs down the face is a side of it.
    return way > 1 && Math.abs((to[0] - from[0]) * outX + (to[2] - from[2]) * outZ) < way / 2;
  };
  const top = outline.filter(isAlong).toSorted((a, b) => b[0][1] + b[1][1] - a[0][1] - a[1][1])[0];
  if (top === undefined) return null;
  const [a, b] = top;
  const way = flatLength(a, b);
  const [alongX, alongZ] = [(b[0] - a[0]) / way, (b[2] - a[2]) / way];
  // Seen along the ridge, right is (-z, x) of the way.
  const isRight = -alongZ * outX + alongX * outZ > 0;
  const [from, to, sign] = isRight ? [a, b, 1] : [b, a, -1];
  const [rightX, rightZ] = [-alongZ * sign, alongX * sign];
  const width = Math.max(...polygons.flat().map(([x, , z]) => (x - from[0]) * rightX + (z - from[2]) * rightZ));
  return { from, to, normal, width, steepness: (normal[0] * rightX + normal[2] * rightZ) / normal[1] };
}

const yawAlong = ({ from, to }: Part): number => yawOf(to[0] - from[0], to[2] - from[2]);
/** Degrees that the ridge turns for each unit, between two parts of it. */
const bendOf = (a: Part, b: Part): number => turnBetween(yawAlong(a), yawAlong(b)) / ((flatLength(a.from, a.to) + flatLength(b.from, b.to)) / 2);

/** Joins the parts that go on from each other, as long as they bend the same way. */
function joined(parts: readonly Part[]): Part[][] {
  const next = new Map<Part, Part>();
  const taken = new Set<Part>();
  for (const part of parts) {
    const after = parts.find((other) => other !== part && !taken.has(other) && isSame(part.to, other.from) && dot(part.normal, other.normal) > RIDGE.normal);
    if (after === undefined) continue;
    next.set(part, after);
    taken.add(after);
  }
  const firsts = parts.filter((part) => !taken.has(part));
  return firsts.flatMap((first) => {
    const rows: Part[][] = [[first]];
    let bend: number | null = null;
    for (let part = first, after = next.get(first); after !== undefined; part = after, after = next.get(after)) {
      const now = bendOf(part, after);
      if (bend !== null && Math.abs(now - bend) > RIDGE.bend) {
        rows.push([after]);
        bend = null;
        continue;
      }
      bend ??= now;
      rows.at(-1)?.push(after);
    }
    return rows;
  });
}

/** Every slope that can be ridden, in one of its two directions. */
export function ridgesOf(solids: readonly Convex[]): SlopeWithWidth[] {
  const parts = solids.flatMap((solid) => sidesOf(solid).flatMap(({ normal, polygons }) => partOf(normal, polygons) ?? []));
  return joined(parts.filter(({ width }) => width >= RIDGE.narrowest)).flatMap((row) => {
    const long = row.reduce((sum, { from, to }) => sum + flatLength(from, to), 0);
    const [first] = row;
    if (first === undefined || long < RIDGE.shortest) return [];
    return {
      ridge: [first.from, ...row.map(({ to }) => to)],
      face: 'right' as const,
      steepness: row.reduce((sum, { steepness }) => sum + steepness, 0) / row.length,
      width: Math.max(...row.map(({ width }) => width)),
    };
  });
}

export function reversed({ ridge, face, ...rest }: SlopeWithWidth): SlopeWithWidth {
  return { ...rest, ridge: ridge.toReversed(), face: face === 'right' ? 'left' : 'right' };
}
