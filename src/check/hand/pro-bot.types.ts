import type { Point } from '../../lib/geometry/geometry.types';
import type { Spot } from './steering';

/** One sweep of the mouse with the key of its side held. */
export interface Strafe {
  readonly seconds: number;
  /** Where the view ends, in degrees left of the direction to the landing spot. */
  readonly past: number;
}

/** Running in a bend is faster than running straight. */
export interface Lean {
  readonly side: 'left' | 'right';
  /** Degrees between where the keys push and where the player goes. About 18 is fastest. */
  readonly angle: number;
}

/**
 * A KZTimer prestrafe: W and a strafe key from the first step, and one long turn
 * to that side. Both angles are the view, in degrees left of the way from the
 * takeoff to the landing spot.
 */
export interface Prestrafe {
  readonly side: 'left' | 'right';
  readonly from: number;
  readonly to: number;
  /** Seconds to get going before the turn. */
  readonly wait: number;
  /** The turn may last longer than the run: a view that stops loses the speed. */
  readonly seconds: number;
}

/** What catches the player at the end of a flight. */
export type Catch = 'ground' | 'ladder' | 'slide' | 'water' | 'boost';

/** A jump, or a fall when it starts in the air. */
export interface Flight {
  readonly kind: 'flight';
  /** Runs to here first. Without it the jump is a hop: off again on the tick it lands. */
  readonly runTo?: Spot;
  /** Prestrafes on the way there: W and a strafe key, with the view turning to that side. */
  readonly lean?: Lean;
  /** Instead of a lean, where the room lets a turn run faster. */
  readonly prestrafe?: Prestrafe;
  readonly land: Spot;
  readonly strafes: readonly Strafe[];
  /**
   * Turns each strafe further to the side where the landing spot is, seen from
   * the way the player really flies: this many degrees for each degree off.
   */
  readonly steer?: number;
  /** Seconds after takeoff that the legs come up. */
  readonly tuck?: number;
  /** Seconds after takeoff that W goes down again, to get hold of something. */
  readonly reach?: number;
  /** Keeps jump down the whole way: that skips over water, and hops the moment there is ground. */
  readonly glide?: boolean;
  /** Where the view ends up, for a ladder. */
  readonly pitch?: number;
  readonly into: Catch;
}

/** W and a strafe key at once, with the view at an angle to the ladder. */
export interface Climb {
  readonly kind: 'climb';
  readonly yaw: number;
  readonly pitch: number;
  readonly side: 'left' | 'right';
  readonly turnSeconds: number;
  /** Feet height to jump off at. Without it the climb goes on over the top. */
  readonly jumpAt?: number;
}

/** Along a slope that is too steep to stand on, holding into it. */
export interface Slide {
  readonly kind: 'slide';
  /** Which of the slopes of the room. */
  readonly slope: number;
  /** How far from the ridge to be along the way, with straight lines in between. */
  readonly line: readonly LinePoint[];
  /** Part of the slope at which to let go, for a drop from the middle of it. Without it the ride goes on to the end. */
  readonly leave?: number;
}

export interface LinePoint {
  /** Part of the slope's length, from 0 to 1. */
  readonly at: number;
  /** Distance from the ridge, level. */
  readonly width: number;
}

/** A face too steep to stand on, below a ridge that is straight or bends evenly. */
export interface Slope {
  /** The ridge, in the direction it is ridden. */
  readonly ridge: readonly Point[];
  /** The side of the ridge that is ridden, seen in that direction. */
  readonly face: 'left' | 'right';
  /** How far it falls for each unit across. */
  readonly steepness: number;
}

/** Through water with W held, looking at one spot after the other. Over on dry ground, on a ladder, in the air beside the water, or at the last spot. */
export interface Swim {
  readonly kind: 'swim';
  /** Where the feet go. */
  readonly through: readonly Point[];
  readonly turnSeconds: number;
  /** Holds jump from this spot on, to rise and hop out. */
  readonly riseFrom?: number;
}

/** Stands still, for a platform to come or to get somewhere. */
export interface Wait {
  readonly kind: 'wait';
  readonly seconds: number;
}

export type ProMove = Flight | Climb | Slide | Swim | Wait;
