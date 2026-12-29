import type { Mistake } from './strafe-trainer.config';

export type StrafeSide = 'left' | 'right';

/** One jump, from the tick after the takeoff to the one that lands. Speeds in u/s, over the ground. */
export interface JumpStrafes {
  /** Ticks in the air. */
  ticks: number;
  /** Those that ended faster than they began. */
  gainTicks: number;
  /** The most that the air acceleration allowed, in ticks that no wall or rule had a hand in. */
  possible: number;
  /** The part of that which was missed, by the mistake that cost it. */
  readonly wasted: Record<Mistake, number>;
}
