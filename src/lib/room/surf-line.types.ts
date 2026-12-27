import type { Point } from '../geometry/geometry.types';
import type { KeyholeReach } from './keyhole.types';
import type { Cursor, RampShape } from './ramp.types';

/** A box measured in a section: ahead, to the right, and up, each from and to. */
export interface BoxPlan {
  readonly ahead: readonly [from: number, to: number];
  readonly right: readonly [from: number, to: number];
  readonly up: readonly [from: number, to: number];
}

/** A wall across the way with one hole in it. */
export interface HolePlan extends BoxPlan {
  readonly hole: Pick<BoxPlan, 'right' | 'up'>;
}

export interface PlacedRamp extends RampShape {
  /** Where its ridge begins: ahead, to the right, and up. */
  readonly at: Point;
  /** Degrees its way is turned to the left of the section's. */
  readonly yaw?: number;
  /** No wall across it, for a ramp that has other ones. */
  readonly isOpen?: true;
  /** How far the wall across it goes, where the usual way would run into something. */
  readonly reach?: Partial<KeyholeReach>;
}

/** Ground to hop on. */
export interface StonePlan extends BoxPlan {
  /** A wall at its far end, with a hole so low that only someone who hops on it gets through this one and the next. */
  readonly hasWindow?: true;
}

/** Ground that rises or sinks evenly along the way. `up` is its height at each end. */
export interface WedgePlan extends BoxPlan {
  readonly bottom: number;
}

/**
 * A part of the way that is measured from one place. It looks along an axis of
 * the room. `at` is measured from the section before it. The first one of a
 * stage starts at the far edge of the pad, in the middle.
 */
export interface SectionPlan {
  readonly at: Point;
  /** Degrees to the left of the section before it. Quarter turns only. */
  readonly turn?: number;
  readonly wedges?: readonly WedgePlan[];
  readonly ramps?: readonly PlacedRamp[];
  readonly walls?: readonly BoxPlan[];
  readonly holes?: readonly HolePlan[];
  /** Walls of glass without one. */
  readonly panes?: readonly BoxPlan[];
  readonly blocks?: readonly StonePlan[];
  readonly water?: readonly BoxPlan[];
  /** Glass ground that sends back whoever touches it, so that nobody drops to a later ramp. */
  readonly floors?: readonly BoxPlan[];
  /** Falls that end early. */
  readonly resets?: readonly BoxPlan[];
}

export interface SurfStagePlan {
  readonly name: string;
  readonly sections: readonly SectionPlan[];
  /** Level ground at its end, in the last section, and how far its trigger reaches over it. */
  readonly pad: BoxPlan & { readonly trigger: BoxPlan };
  /**
   * Takes whoever goes through the trigger to the pad, which stands here in the room instead of at the
   * end of the stage. The next stage begins there.
   */
  readonly warp?: Cursor;
}

/** What a surf level is made of besides its stages. */
export interface SurfLevelPlan {
  readonly stages: readonly SurfStagePlan[];
  readonly startSign: string;
}
