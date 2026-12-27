import type { Box, Point } from '../geometry/geometry.types';
import type { Ledge } from './ledge';
import type { Cursor, Ramp, RampPlan } from './ramp.types';

/** From one number to another. */
export type Span = readonly [from: number, to: number];

/** A box measured from the middle of the top of a block, in the direction that leads on from it. */
export interface WallPlan {
  readonly ahead: Span;
  readonly right: Span;
  readonly up: Span;
}

interface StepPlan {
  readonly name: string;
  /** Edge to edge along the way. */
  readonly gap: number;
  /** Middle to middle, to the right. */
  readonly aside?: number;
  /** Top to top. */
  readonly rise?: number;
  /** Degrees the way turns left here. Quarter turns only. */
  readonly turn?: number;
  readonly walls?: readonly WallPlan[];
}

/** Something to land on and hop off again. */
export interface BlockPlan extends StepPlan {
  readonly kind: 'block';
  readonly width: number;
  readonly length: number;
  /** Going past this block is a new stage. */
  readonly stage?: string;
}

/** A ladder across the way. `rise` is to its lowest rung, and the way goes on from there. */
export interface LadderPlan extends StepPlan {
  readonly kind: 'ladder';
  readonly width: number;
  readonly height: number;
  /** How far the wall behind it sticks out on every side. */
  readonly frame: number;
}

/** A ramp to surf on. The way goes on from the end of its ridge. */
export interface SurfPlan extends RampPlan {
  readonly kind: 'ramp';
  readonly name: string;
}

export type HopPlan = BlockPlan | LadderPlan | SurfPlan;

export interface PlacedBlock {
  readonly kind: 'block';
  readonly name: string;
  readonly ledge: Ledge;
  /** The middle of the top, and the way on. */
  readonly cursor: Cursor;
  readonly stage?: string;
}

export interface PlacedLadder {
  readonly kind: 'ladder';
  readonly name: string;
  readonly rungs: Box;
  readonly frame: Box;
  /** Out of the face that is climbed. */
  readonly normal: Point;
}

export interface PlacedRamp {
  readonly kind: 'ramp';
  readonly name: string;
  readonly ramp: Ramp;
}

export type PlacedHop = PlacedBlock | PlacedLadder | PlacedRamp;

export interface HopPath {
  readonly hops: readonly PlacedHop[];
  readonly walls: readonly Box[];
}
