import { brushFromAABB, vec3 } from '@unsurf/cs-movement';
import type { Brush, Plane } from '@unsurf/cs-movement';
import { DEGENERATE_LENGTH, MERGE_EPSILON, SAME_NORMAL_EPSILON } from './geometry.config';
import type { Box, Convex, Face, Point } from './geometry.types';
import { average, cross, dot, length, scale, subtract } from './vector';

const AXES: readonly Point[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export function boxCorners({ min, max }: Box): Point[] {
  const corners: Point[] = [];
  for (const x of [min[0], max[0]]) {
    for (const y of [min[1], max[1]]) {
      for (const z of [min[2], max[2]]) corners.push([x, y, z]);
    }
  }
  return corners;
}

export function boundsOf(points: readonly Point[]): Box {
  const axis = (index: 0 | 1 | 2, pick: (...values: number[]) => number): number =>
    pick(...points.map((point) => point[index]));
  return {
    min: [axis(0, Math.min), axis(1, Math.min), axis(2, Math.min)],
    max: [axis(0, Math.max), axis(1, Math.max), axis(2, Math.max)],
  };
}

function farthestAlong(points: readonly Point[], normal: Point): number {
  return Math.max(...points.map((point) => dot(point, normal)));
}

/** Counter-clockwise order seen from the tip of the normal. */
function orderFace(points: readonly Point[], normal: Point): Point[] {
  const centre = average(points);
  const first = points[0];
  if (first === undefined) return [];
  const right = subtract(first, centre);
  const up = cross(normal, right);
  const angle = (point: Point): number => {
    const offset = subtract(point, centre);
    return Math.atan2(dot(offset, up), dot(offset, right));
  };
  return points.toSorted((a, b) => angle(a) - angle(b));
}

/** Every plane through three corners that has all other corners behind it. */
function hullFaces(points: readonly Point[]): Face[] {
  const faces: Face[] = [];
  const consider = (corners: readonly Point[], normal: Point, distance: number): void => {
    if (farthestAlong(points, normal) > distance + MERGE_EPSILON) return;
    // A slightly twisted side is two triangles with nearly the same normal, so the corners count too.
    const isKnown = faces.some(
      (face) => dot(face.normal, normal) > 1 - MERGE_EPSILON && corners.every((corner) => face.points.includes(corner)),
    );
    if (isKnown) return;
    const onPlane = points.filter((point) => dot(point, normal) > distance - MERGE_EPSILON);
    faces.push({ normal, points: orderFace(onPlane, normal) });
  };
  for (const [i, a] of points.entries()) {
    for (const [j, b] of points.entries()) {
      if (j <= i) continue;
      for (const c of points.slice(j + 1)) {
        const direction = cross(subtract(b, a), subtract(c, a));
        const size = length(direction);
        if (size < DEGENERATE_LENGTH) continue;
        const normal = scale(direction, 1 / size);
        consider([a, b, c], normal, dot(normal, a));
        consider([a, b, c], scale(normal, -1), -dot(normal, a));
      }
    }
  }
  return faces;
}

/**
 * Sweeping a box against a brush grows each plane by the box, which cuts the
 * corners wrong unless the brush also has planes along the world axes and
 * along each of its edges. A map compiler adds these bevels, so do we.
 */
function bevelNormals(faces: readonly Face[]): Point[] {
  const normals: Point[] = [];
  for (const axis of AXES) normals.push(axis, scale(axis, -1));
  for (const { points } of faces) {
    for (const [i, start] of points.entries()) {
      const end = points[(i + 1) % points.length];
      if (end === undefined) continue;
      for (const axis of AXES) {
        const direction = cross(subtract(end, start), axis);
        const size = length(direction);
        if (size < DEGENERATE_LENGTH) continue;
        const normal = scale(direction, 1 / size);
        normals.push(normal, scale(normal, -1));
      }
    }
  }
  return normals;
}

function toPlane(normal: Point, distance: number): Plane {
  return { normal: vec3(...normal), dist: distance };
}

function hullBrush(points: readonly Point[], faces: readonly Face[]): Brush {
  const normals = faces.map((face) => face.normal);
  for (const candidate of bevelNormals(faces)) {
    const known = normals.some((normal) => dot(normal, candidate) > 1 - SAME_NORMAL_EPSILON);
    if (!known) normals.push(candidate);
  }
  const { min, max } = boundsOf(points);
  return {
    planes: normals.map((normal) => toPlane(normal, farthestAlong(points, normal))),
    min: vec3(...min),
    max: vec3(...max),
  };
}

function isAxisAlignedBox(faces: readonly Face[]): boolean {
  return (
    faces.length === AXES.length * 2 &&
    faces.every(({ normal }) => normal.some((part) => Math.abs(part) > 1 - MERGE_EPSILON))
  );
}

/** The convex solid spanned by a set of corners. */
export function convexFromPoints(points: readonly Point[]): Convex {
  const faces = hullFaces(points);
  if (faces.length < 4) throw new Error('A solid needs at least four corners that are not flat.');
  if (isAxisAlignedBox(faces)) {
    const { min, max } = boundsOf(points);
    return { brush: brushFromAABB(vec3(...min), vec3(...max)), faces };
  }
  return { brush: hullBrush(points, faces), faces };
}
