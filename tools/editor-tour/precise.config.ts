/** Pixels that the end of the ridge is pulled to bend the first ramp. */
export const BEND_PULL = { dx: -110, dy: 0 } as const;
/** The row of blocks: as far apart as a player hops who holds W and Space. */
export const ROW = { copies: 4, step: -183 } as const;
export const ROW_FINISH_BY = -660;
export const ROW_JUMP_AT = -100;
/**
 * How the ramps are surfed: off the first floor the run ends at `letGoAt`, then every `look` milliseconds the
 * mouse turns the view along the bend, `pixels` for each degree. It is over `past` units into the second ramp. The mouse stays between
 * `from` and `to`: further out Firefox puts a locked pointer back to the middle, and that turns the view.
 */
export const SURF = { letGoAt: -170, look: 30, pixels: 6, past: 400, over: 80, mouse: { from: 1060, to: 380, y: 430 } } as const;
