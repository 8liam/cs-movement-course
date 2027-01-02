import type { Point } from '../../src/lib/geometry/geometry.types.ts';
import { cross, dot, length, scale, subtract } from '../../src/lib/geometry/vector.ts';
import { CORNER_STEPS, LEAST_SPREAD, ON_PLANE, SAME_CORNER } from './vmf.config.ts';
import type { VmfNode, VmfSolid } from './vmf.types.ts';

interface Side {
  readonly normal: Point;
  readonly distance: number;
}

/** `x y z`, as in the origin of an entity. */
export function readPoint(text: string): Point {
  const [x, y, z, ...more] = text.trim().split(/\s+/).map(Number);
  if (x === undefined || y === undefined || z === undefined || more.length > 0 || ![x, y, z].every(Number.isFinite)) throw new Error(`"${text}" is no place.`);
  return [x, y, z];
}

/** A side is given by three points on it, clockwise seen from outside. */
function readSide(text: string): Side {
  const [a, b, c] = [...text.matchAll(/\(([^)]*)\)/g)].map(([, point]) => readPoint(point ?? ''));
  if (a === undefined || b === undefined || c === undefined) throw new Error(`"${text}" is no plane.`);
  const direction = cross(subtract(a, b), subtract(c, b));
  const normal = scale(direction, 1 / length(direction));
  return { normal, distance: dot(normal, b) };
}

/** Where three planes meet, or null when they meet in no single point. */
function meet(a: Side, b: Side, c: Side): Point | null {
  const across = cross(b.normal, c.normal);
  const spread = dot(a.normal, across);
  if (Math.abs(spread) < LEAST_SPREAD) return null;
  const [ca, ab] = [cross(c.normal, a.normal), cross(a.normal, b.normal)];
  const axis = (index: 0 | 1 | 2): number =>
    Math.round(((across[index] * a.distance + ca[index] * b.distance + ab[index] * c.distance) / spread) * CORNER_STEPS) / CORNER_STEPS + 0;
  return [axis(0), axis(1), axis(2)];
}

function cornersOf(sides: readonly Side[]): Point[] {
  const corners: Point[] = [];
  for (const [i, a] of sides.entries()) {
    for (const [j, b] of sides.entries()) {
      if (j <= i) continue;
      for (const c of sides.slice(j + 1)) {
        const point = meet(a, b, c);
        if (point === null || sides.some(({ normal, distance }) => dot(normal, point) > distance + ON_PLANE)) continue;
        if (!corners.some((corner) => length(subtract(corner, point)) < SAME_CORNER)) corners.push(point);
      }
    }
  }
  return corners;
}

/** A solid of a VMF is what lies behind all of its sides. */
export function readSolid(node: VmfNode): VmfSolid {
  const id = node.keys.get('id') ?? '';
  const faces = node.children.filter(({ name }) => name === 'side');
  if (faces.some(({ children }) => children.some(({ name }) => name === 'dispinfo'))) throw new Error(`Solid ${id} has a displacement, and a map here can not have one.`);
  const sides = faces.map(({ keys }) => readSide(keys.get('plane') ?? ''));
  const corners = cornersOf(sides);
  const values = ([0, 1, 2] as const).map((axis) => new Set(corners.map((corner) => corner[axis])).size);
  return {
    id,
    corners,
    isBox: corners.length === 8 && values.every((count) => count === 2),
    materials: [...new Set(faces.map(({ keys }) => (keys.get('material') ?? '').toLowerCase()))],
  };
}
