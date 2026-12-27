/** Between letting go of one strafe key and pressing the other, in seconds. Each strafe takes the next one. */
export const KEY_GAPS = [0.008, 0.017, 0.004, 0.012, 0.02, 0.006, 0.014] as const;
/** No finger taps a strafe key for less than this. */
export const SHORTEST_PRESS = 0.055;
/** How long the jump key stays down after takeoff. */
export const JUMP_HOLD = 0.09;
/** Closer to the landing spot than this, its direction says nothing any more. */
export const NEAR = 40;
/** How often the view is corrected on the ground, and how long one correction takes. */
export const RUN_CORRECTION = { every: 0.12, seconds: 0.2 } as const;
/** W and a strafe key push halfway between the two, this far off the view. */
export const DIAGONAL = 45;
/** Slower than this a player has no direction to lean from yet. */
export const LEAN_FROM_SPEED = 60;
/** A slide right after another one only counts after this long: the player is still leaving the first. */
export const SLOPE_CLEARANCE = 0.1;
/** The most degrees off its way that a player corrects in one strafe. */
export const MOST_OFF = 20;
/** The view goes down to the landing spot, but not all the way. */
export const TILT = { part: 0.55, seconds: 0.42, min: -32, max: 12 } as const;
/** The view is more than this many degrees from where the hand left it: that was not the hand. */
export const TURNED_BY_GAME = 1;
/** The most speed the keys give a player in the air along the way they push. */
export const AIR_PUSH = 30;
/** How the view keeps a player on the line along a slope. */
export const SLIDE_HAND = {
  gain: 2.6,
  maxClimb: 260,
  maxAngle: 40,
  pitch: -6,
  every: 0.07,
  seconds: 0.16,
} as const;
/** A ridge further up or down than this belongs to another turn of the spiral. */
export const SPIRAL_ROOM = 640;
/** A swimmer this close to a spot goes on to the next one, and looks where to go this often. */
export const SWIM = { near: 24, every: 0.1 } as const;
