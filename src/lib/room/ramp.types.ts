import type { Point } from '../geometry/geometry.types';
import type { Ruling } from './room.types';

export type Side = 'left' | 'right';

/** What a ramp looks like, wherever it stands. */
export interface RampShape {
  /** The side of the ridge that is ridden. */
  readonly face: Side;
  /** Along the ridge. */
  readonly length: number;
  /** How far the ridge sinks per unit of length. Uphill below zero. */
  readonly fall: number;
  /** The same at its end, for a ridge that sags or arches evenly. As much as `fall` when left out. */
  readonly fallAtEnd?: number;
  /** Degrees it bends to the left. */
  readonly turn?: number;
  readonly width: number;
  /** How far it falls for each unit across. */
  readonly steepness: number;
  /** How long the hole over it is, along a straight ramp. Whoever falls past instead of riding it hits the face in a long one. */
  readonly tunnel?: number;
  /** How far the other side reaches out. As far as the ridden one makes a spine with two faces. */
  readonly back?: number;
}

/** One ramp, measured from the end of the ridge before it or the edge of the pad. */
export interface RampPlan extends RampShape {
  /** On from the last ridge, and to the right of it. */
  readonly gap: number;
  readonly aside: number;
  /** Down from the last ridge. */
  readonly drop: number;
}

/** A place on the way and the direction of it. */
export interface Cursor {
  readonly at: Point;
  readonly yaw: number;
}

/** A ramp that is laid down. Its face is too steep to stand on. */
export interface Ramp {
  /** In the direction it is ridden. Straight, or bent evenly. */
  readonly ridge: readonly Point[];
  /** The side of the ridge that is ridden, seen in that direction. */
  readonly face: Side;
  /** How far it falls for each unit across. */
  readonly steepness: number;
  readonly width: number;
  /** Middle of the bottom edge of each end. */
  readonly foot: readonly Point[];
  readonly back: readonly Point[];
}

/** A convex part of a ramp. */
export interface RampPiece {
  readonly points: readonly Point[];
  readonly ruling: Ruling;
}
