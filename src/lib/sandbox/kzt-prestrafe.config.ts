/**
 * How KZTimer lets a player run faster than 250 u/s, in seconds instead of its
 * ticks (it only runs at 128). The numbers are the ones GOKZ's KZTimer mode
 * plays with. This is not its code.
 */
export const KZT = {
  /** 276 of 250. */
  most: 1.104,
  /** Part of the running speed gained for each second of turning. */
  gain: 0.24,
  /** After turning for this long, the gain is used up and turns into a loss. */
  lasts: 0.58,
  fade: 0.16,
  /** Turning against the strafe key costs this much a second. */
  against: 5,
  /** The speed stays for this long after the last turn. */
  keeps: 0.2,
  /** Below this speed there is nothing to gain. */
  fromSpeed: 248.9,
} as const;
/** `sv_ladder_scale_speed` on KZTimer servers: 200 u/s straight up, not 156. */
export const KZT_LADDER_SCALE = 1;
/** The most speed a hop leaves the ground with. */
export const KZT_HOP_SPEED = 380;
