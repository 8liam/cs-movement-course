/** Changes of speed smaller than this in one tick are rounding, in u/s. */
export const SPEED_NOISE = 1e-4;
/** When a tick ends this far from what the keys and the view gave, a wall or a rule had a hand in it. In u/s. */
export const BUMP = 0.05;
/** A slow hand does not turn in every tick. A turn goes on for so long after its last one, in seconds. */
export const TURN_MEMORY = 0.05;
/** Bars that fit on the screen. The strafes before those are still counted. */
export const SHOWN_STRAFES = 12;

/** Jumps shorter than this get no hint, in seconds. A jump on level ground takes about 0.75. */
export const HINT_AIR_TIME = 0.3;
/**
 * What goes wrong in a strafe.
 * slow: the view lags behind the way the player flies. fast: it runs ahead.
 * wrong-left: A with a turn to the right. wrong-right: D with a turn to the left.
 * forward, back: the key holds up a strafe that would gain without it.
 * both: A and D together. none: no key to the side.
 */
export const MISTAKES = ['slow', 'fast', 'wrong-left', 'wrong-right', 'forward', 'back', 'both', 'none'] as const;
export type Mistake = (typeof MISTAKES)[number];

/**
 * A mistake is worth a hint when it cost at least this share of what the jump could have gained. How fast to turn is a
 * matter of degree, and nobody has it right all the time. A wrong key is a mistake at once.
 */
export const HINT_SHARES = {
  slow: 0.5,
  fast: 0.5,
  'wrong-left': 0.25,
  'wrong-right': 0.25,
  forward: 0.25,
  back: 0.25,
  both: 0.25,
  none: 0.5,
} as const satisfies Record<Mistake, number>;
