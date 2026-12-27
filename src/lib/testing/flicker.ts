import type { Face, Point } from '../geometry/geometry.types';
import { cross, dot, length, subtract } from '../geometry/vector';
import type { BuiltRoom } from '../map/map.types';
import { FLICKER_AREA, FLICKER_DISTANCE } from './testing.config';

/** The part of a polygon on the inner side of one edge plane. */
function clip(points: readonly Point[], normal: Point, distance: number): Point[] {
  const kept: Point[] = [];
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length];
    if (b === undefined) continue;
    const da = dot(a, normal) - distance;
    const db = dot(b, normal) - distance;
    if (da <= 0) kept.push(a);
    if (da * db >= 0) continue;
    const t = da / (da - db);
    kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  }
  return kept;
}

function area(points: readonly Point[]): number {
  const [origin] = points;
  if (origin === undefined) return 0;
  let twice = 0;
  for (const [i, b] of points.entries()) {
    const c = points[i + 1];
    if (c !== undefined) twice += length(cross(subtract(b, origin), subtract(c, origin)));
  }
  return twice / 2;
}

function overlap(a: Face, b: Face): number {
  if (dot(a.normal, b.normal) < 0.9999) return 0;
  const [pointA] = a.points;
  const [pointB] = b.points;
  if (pointA === undefined || pointB === undefined) return 0;
  if (Math.abs(dot(subtract(pointA, pointB), a.normal)) > FLICKER_DISTANCE) return 0;
  let shared = [...a.points];
  for (const [i, start] of b.points.entries()) {
    const end = b.points[(i + 1) % b.points.length];
    if (end === undefined) continue;
    const outward = cross(subtract(end, start), b.normal);
    shared = clip(shared, outward, dot(outward, start));
  }
  return area(shared);
}

/** Pairs of faces that share a plane, a direction and some area, so they would flicker. */
export function findFlicker(room: BuiltRoom): string[] {
  const faces = [...room.solids, ...room.ladders].flatMap((solid) => solid.faces);
  const problems: string[] = [];
  for (const [i, a] of faces.entries()) {
    for (const b of faces.slice(i + 1)) {
      if (overlap(a, b) < FLICKER_AREA) continue;
      problems.push(
        `normal ${a.normal.map((n) => n.toFixed(2)).join(' ')} near ${a.points[0]?.join(' ')} and ${b.points[0]?.join(' ')}`,
      );
    }
  }
  return problems;
}
