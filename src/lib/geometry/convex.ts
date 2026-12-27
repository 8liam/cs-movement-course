import { brushFromAABB, vec3 } from '@unsurf/cs-movement';
import type { Brush, Plane } from '@unsurf/cs-movement';
import { DEGENERATE_LENGTH, LEAST_FACES, MERGE_EPSILON, SAME_NORMAL_EPSILON } from './geometry.config';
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

/** The same corners always in the same order, by x, then y, then z. Their order decides the order of the planes. */
export function sortCorners(points: readonly Point[]): Point[] {
  return points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
}

function farthestAlong(points: readonly Point[], normal: Point): number {
  let farthest = -Infinity;
  for (const point of points) farthest = Math.max(farthest, dot(point, normal));
  return farthest;
}

/** A corner of a face, measured from the middle of it. */
interface Spoke {
  readonly point: Point;
  readonly right: number;
  readonly up: number;
}

/**
 * Compares two directions by their angle from half a turn below zero to half a turn above, with products
 * only. The order of the corners decides the order of the bevels, and with it the hash, so no function that
 * differs between engines may have a say in it.
 */
function byAngle(a: Spoke, b: Spoke): number {
  const [isAUnder, isBUnder] = [a.up < 0, b.up < 0];
  if (isAUnder !== isBUnder) return isAUnder ? -1 : 1;
  const turn = b.right * a.up - a.right * b.up;
  // On one line through the middle, the angle of zero comes before half a turn.
  return turn === 0 ? Math.sign(b.right) - Math.sign(a.right) : turn;
}

/** Counter-clockwise order seen from the tip of the normal. */
function orderFace(points: readonly Point[], normal: Point): Point[] {
  const centre = average(points);
  const first = points[0];
  if (first === undefined) return [];
  const right = subtract(first, centre);
  const up = cross(normal, right);
  return points
    .map((point): Spoke => {
      const offset = subtract(point, centre);
      return { point, right: dot(offset, right), up: dot(offset, up) };
    })
    .toSorted(byAngle)
    .map(({ point }) => point);
}

/** The sides of a plane that have no corners beyond it. Most planes cut through the solid, which a few corners tell. */
function emptySides(points: readonly Point[], [nx, ny, nz]: Point, distance: number): { front: boolean; back: boolean } {
  let front = true;
  let back = true;
  for (const [x, y, z] of points) {
    const along = x * nx + y * ny + z * nz;
    if (along > distance + MERGE_EPSILON) front = false;
    else if (along < distance - MERGE_EPSILON) back = false;
    if (!front && !back) break;
  }
  return { front, back };
}

/** Every plane through three corners that has all other corners behind it. */
export function hullFaces(points: readonly Point[]): Face[] {
  const faces: Face[] = [];
  const add = (corners: readonly Point[], normal: Point, distance: number): void => {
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
      const along = subtract(b, a);
      for (let k = j + 1; k < points.length; k++) {
        const c = points[k];
        if (c === undefined) continue;
        const direction = cross(along, subtract(c, a));
        const size = length(direction);
        if (size < DEGENERATE_LENGTH) continue;
        const normal = scale(direction, 1 / size);
        const distance = dot(normal, a);
        const { front, back } = emptySides(points, normal, distance);
        if (front) add([a, b, c], normal, distance);
        if (back) add([a, b, c], scale(normal, -1), -distance);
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
function bevelNormals(corners: readonly Point[], faces: readonly Face[]): Point[] {
  const normals: Point[] = [];
  for (const axis of AXES) normals.push(axis, scale(axis, -1));
  // Two faces share each edge. Once is enough.
  const seen = new Set<number>();
  for (const { points } of faces) {
    for (const [i, start] of points.entries()) {
      const end = points[(i + 1) % points.length];
      if (end === undefined) continue;
      const [from, to] = [corners.indexOf(start), corners.indexOf(end)];
      const edge = Math.min(from, to) * corners.length + Math.max(from, to);
      if (seen.has(edge)) continue;
      seen.add(edge);
      const along = subtract(end, start);
      for (const axis of AXES) {
        const direction = cross(along, axis);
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
  for (const candidate of bevelNormals(points, faces)) {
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

/** Exactly along an axis. A side that is a little off it reaches past the box around it by more, the larger it is. */
function isAlongAxis(normal: Point): boolean {
  return normal.filter((part) => part === 0).length === AXES.length - 1;
}

function isAxisAlignedBox(faces: readonly Face[]): boolean {
  return faces.length === AXES.length * 2 && faces.every(({ normal }) => isAlongAxis(normal));
}

function toConvex(points: readonly Point[], faces: readonly Face[]): Convex {
  if (isAxisAlignedBox(faces)) {
    const { min, max } = boundsOf(points);
    return { brush: brushFromAABB(vec3(...min), vec3(...max)), faces };
  }
  return { brush: hullBrush(points, faces), faces };
}

/** The convex solid spanned by a set of corners. */
export function convexFromPoints(points: readonly Point[]): Convex {
  const faces = hullFaces(points);
  if (faces.length < LEAST_FACES) throw new Error('A solid needs at least four corners that are not flat.');
  return toConvex(points, faces);
}

/**
 * The same for a solid whose sides are known, which spares looking for them among many corners. Each side
 * is flat and is given by its corners, counter-clockwise seen from outside.
 */
export function convexFromSides(points: readonly Point[], sides: readonly (readonly Point[])[]): Convex {
  const faces = sides.map((side): Face => {
    const [a, b, c] = side;
    if (a === undefined || b === undefined || c === undefined) throw new Error('A side needs at least three corners.');
    const direction = cross(subtract(b, a), subtract(c, a));
    return { normal: scale(direction, 1 / length(direction)), points: side };
  });
  return toConvex(points, faces);
}
