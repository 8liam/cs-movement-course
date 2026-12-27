import type { Point } from '../geometry/geometry.types';

/** A convex piece of a wall, by its corners. */
export type WallPiece = readonly Point[];

/** How far a wall goes from the ridge it stands on, and from the foot down. */
export interface KeyholeReach {
  readonly left: number;
  readonly right: number;
  readonly up: number;
  readonly down: number;
}
