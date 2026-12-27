import type { Vec3 } from '@unsurf/cs-movement';
import { FULL_TURN, HALF_TURN } from '../../lib/geometry/geometry.config';

/** x and z. */
export type Spot = readonly [x: number, z: number];

export const DEGREES_TO_RADIANS = Math.PI / HALF_TURN;
export const RADIANS_TO_DEGREES = HALF_TURN / Math.PI;

/** Yaw that looks from one spot to another, in degrees. 0 is -Z, 90 is -X. */
export function yawTo(from: Readonly<Vec3>, x: number, z: number): number {
  return Math.atan2(from.x - x, from.z - z) * RADIANS_TO_DEGREES;
}

/** Yaw of a horizontal direction, in degrees. */
export function yawOf(x: number, z: number): number {
  return Math.atan2(-x, -z) * RADIANS_TO_DEGREES;
}

/** Signed shortest turn from one yaw to another, within -180 to 180. */
export function turnBetween(from: number, to: number): number {
  const turn = (to - from) % FULL_TURN;
  if (turn > HALF_TURN) return turn - FULL_TURN;
  if (turn < -HALF_TURN) return turn + FULL_TURN;
  return turn;
}

export function distanceTo(from: Readonly<Vec3>, x: number, z: number): number {
  return Math.hypot(from.x - x, from.z - z);
}
