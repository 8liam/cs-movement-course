import { hullFaces, sortCorners } from './convex';
import { LEAST_FACES, MERGE_EPSILON, SPREAD_EPSILON } from './geometry.config';
import type { Face, Point } from './geometry.types';
import { cross, dot, length, subtract } from './vector';

export type HullProblem =
  /** Two corners in one place. */
  | { readonly kind: 'same'; readonly corner: number; readonly other: number }
  /** All corners in one plane. */
  | { readonly kind: 'flat' }
  /** So little between its sides that they can not be told apart. */
  | { readonly kind: 'thin' }
  /** Corners that are not at the outside, or lie in the middle of a side or an edge. */
  | { readonly kind: 'inside'; readonly corners: readonly number[] };

/** Three sides that meet in a point and nowhere else make a corner. */
function isCorner(faces: readonly Face[]): boolean {
  return faces.some(({ normal: a }, i) =>
    faces.slice(i + 1).some(({ normal: b }, j) => {
      const along = cross(a, b);
      return faces.slice(i + j + 2).some(({ normal: c }) => Math.abs(dot(along, c)) > SPREAD_EPSILON);
    }),
  );
}

/** Two sides at every edge, or there is a hole. */
function isClosed(points: readonly Point[], faces: readonly Face[]): boolean {
  const met = new Map<number, number>();
  for (const { points: corners } of faces) {
    for (const [i, start] of corners.entries()) {
      const [from, to] = [points.indexOf(start), points.indexOf(corners[(i + 1) % corners.length] ?? start)];
      const edge = Math.min(from, to) * points.length + Math.max(from, to);
      met.set(edge, (met.get(edge) ?? 0) + 1);
    }
  }
  return [...met.values()].every((count) => count === 2);
}

/** Says why these corners do not span a solid in which each of them counts, or null. */
export function hullProblem(points: readonly Point[]): HullProblem | null {
  for (const [corner, point] of points.entries()) {
    const other = points.findIndex((candidate) => length(subtract(candidate, point)) < MERGE_EPSILON);
    if (other < corner) return { kind: 'same', corner, other };
  }
  // In the order in which it is laid out, so that the order in the file has no say in it.
  const faces = hullFaces(sortCorners(points));
  if (faces.length < LEAST_FACES) return { kind: 'flat' };
  const inside = [...points.keys()].filter((index) => !isCorner(faces.filter((face) => face.points.some((point) => point === points[index]))));
  if (inside.length > 0) return { kind: 'inside', corners: inside };
  return isClosed(points, faces) ? null : { kind: 'thin' };
}
