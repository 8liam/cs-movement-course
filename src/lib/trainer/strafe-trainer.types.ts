import type { Mistake } from './strafe-trainer.config';

export type StrafeSide = 'left' | 'right';

/** Speeds in u/s, over the ground. */
export interface Gains {
  /** Ticks in the air. */
  ticks: number;
  /** Those that ended faster than they began. */
  gainTicks: number;
  gained: number;
  lost: number;
  /** What was gained less what was lost, in ticks that no wall or rule had a hand in. */
  net: number;
  /** The most that the air acceleration allowed in those same ticks. */
  possible: number;
}

export interface Strafe extends Gains {
  readonly side: StrafeSide;
}

/** One jump, from the tick after the takeoff to the one that lands. */
export interface JumpStrafes extends Gains {
  readonly strafes: Strafe[];
  /** A jump soon after a landing. */
  readonly isHop: boolean;
  /** Speed before the tick that jumped. */
  readonly pre: number;
  /** Speed after it. */
  readonly takeoff: number;
  /** The speed that each mistake cost. */
  readonly wasted: Record<Mistake, number>;
}

/** Why nothing is measured: strafes are only counted in a jump from the ground that ends on the ground. */
export type Unmeasured = 'surf' | 'ladder' | 'water';
