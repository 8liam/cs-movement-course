import type { Point } from '../geometry/geometry.types';
import { dot, subtract } from '../geometry/vector';
import type { Ray } from '../editor/pick';
import { pointOn } from '../editor/pick';
import type { Spot } from './camera';
import { MOST_REACH } from './view.config';

const PARALLEL = 1e-4;

/** How far along a line the place is that a line of sight comes closest to. Null when it runs along it. */
export function reachAlong({ from, along }: Ray, origin: Point, axis: Point): number | null {
  const between = dot(axis, along);
  const room = 1 - between * between;
  if (room < PARALLEL) return null;
  const offset = subtract(from, origin);
  return (dot(offset, axis) - between * dot(offset, along)) / room;
}

/** Where a line of sight meets a plane. Null when it does not, or only far away. */
export function meetPlane(ray: Ray, on: Point, normal: Point): Point | null {
  const speed = dot(normal, ray.along);
  if (Math.abs(speed) < PARALLEL) return null;
  const distance = dot(normal, subtract(on, ray.from)) / speed;
  // A flat view has no front and back.
  return Math.abs(distance) > MOST_REACH ? null : pointOn(ray, distance);
}

const UP: Point = [0, 1, 0];
const DEGREES = 180 / Math.PI;

/** Degrees to the left from north, seen from `pivot`. Null when the line of sight does not meet the ground there. */
export function angleAround(ray: Ray, pivot: Point): number | null {
  const at = meetPlane(ray, pivot, UP);
  return at === null ? null : Math.atan2(pivot[0] - at[0], pivot[2] - at[2]) * DEGREES;
}

/** All the way a hand goes around `pivot`, also more than one round. Null while that can not be told. */
export function windAround(ray: Ray, pivot: Point): (ray: Ray) => number | null {
  let last = angleAround(ray, pivot) ?? 0;
  let way = 0;
  return (now) => {
    const angle = angleAround(now, pivot);
    if (angle === null) return null;
    way += ((angle - last + 540) % 360) - 180;
    last = angle;
    return way;
  };
}

/** Pixels from a spot to a line between two others. */
export function distanceToLine({ x, y }: Spot, a: Spot, b: Spot): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const size = dx * dx + dy * dy;
  const t = size === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / size));
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
}

/** Is a spot inside of a shape with these corners? */
export function isInside({ x, y }: Spot, corners: readonly Spot[]): boolean {
  let isIn = false;
  for (const [index, a] of corners.entries()) {
    const b = corners[(index + 1) % corners.length] ?? a;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) isIn = !isIn;
  }
  return isIn;
}
