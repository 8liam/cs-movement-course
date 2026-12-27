import type { Box, Convex, Point } from '../geometry/geometry.types';
import { cross, dot, length, scale, subtract } from '../geometry/vector';

const AXES: readonly Point[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** A direction shorter than this is none. */
const NO_LENGTH = 1e-9;

/** A solid as it is drawn, with nothing taken from the planes that the physics uses. */
export interface Drawn {
  readonly corners: readonly Point[];
  readonly polygons: readonly { readonly normal: Point; readonly points: readonly Point[] }[];
  /** All directions in which a gap between this solid and a box can show. */
  readonly directions: readonly Point[];
}

function unit(direction: Point): Point[] {
  const size = length(direction);
  return size < NO_LENGTH ? [] : [scale(direction, 1 / size)];
}

export function drawnOf({ faces }: Convex): Drawn {
  const polygons = faces.map(({ points }) => {
    let sum: Point = [0, 0, 0];
    for (const [index, point] of points.entries()) {
      const [ax, ay, az] = cross(subtract(point, points[0] ?? point), subtract(points[(index + 1) % points.length] ?? point, points[0] ?? point));
      sum = [sum[0] + ax, sum[1] + ay, sum[2] + az];
    }
    return { normal: unit(sum)[0] ?? sum, points };
  });
  const edges = polygons.flatMap(({ points }) => points.map((point, index) => subtract(points[(index + 1) % points.length] ?? point, point)));
  const directions = [...AXES, ...polygons.map(({ normal }) => normal), ...edges.flatMap((edge) => AXES.flatMap((axis) => unit(cross(edge, axis))))];
  return { corners: polygons.flatMap(({ points }) => points), polygons, directions };
}

/** The widest gap between a box and the solid, seen along every direction that counts. Below zero they overlap. */
export function gapTo({ corners, directions }: Drawn, box: Box): number {
  const middle = scale([box.min[0] + box.max[0], box.min[1] + box.max[1], box.min[2] + box.max[2]], 0.5);
  const half = scale(subtract(box.max, box.min), 0.5);
  let widest = -Infinity;
  for (const direction of directions) {
    const reach = Math.abs(direction[0]) * half[0] + Math.abs(direction[1]) * half[1] + Math.abs(direction[2]) * half[2];
    const at = dot(middle, direction);
    let [low, high] = [Infinity, -Infinity];
    for (const corner of corners) {
      const along = dot(corner, direction);
      low = Math.min(low, along);
      high = Math.max(high, along);
    }
    widest = Math.max(widest, at - reach - high, low - at - reach);
  }
  return widest;
}

/** Where a line from outside first meets a side that is drawn, and that side. */
export function firstHit({ polygons }: Drawn, from: Point, to: Point): { readonly fraction: number; readonly normal: Point; readonly at: Point } | null {
  const way = subtract(to, from);
  let best: ReturnType<typeof firstHit> = null;
  for (const { normal, points } of polygons) {
    const speed = dot(way, normal);
    const [corner] = points;
    if (speed >= 0 || corner === undefined) continue;
    const fraction = dot(subtract(corner, from), normal) / speed;
    if (fraction < 0 || fraction > 1 || (best !== null && best.fraction <= fraction)) continue;
    const at: Point = [from[0] + way[0] * fraction, from[1] + way[1] * fraction, from[2] + way[2] * fraction];
    const isInside = points.every((point, index) => dot(cross(subtract(points[(index + 1) % points.length] ?? point, point), subtract(at, point)), normal) >= 0);
    if (isInside) best = { fraction, normal, at };
  }
  return best;
}

