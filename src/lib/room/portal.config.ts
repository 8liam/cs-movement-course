export const PORTAL = {
  /** Its picture stands this deep in the doorway. */
  recess: 8,
  /** Touching it from this close counts. */
  reach: 4,
  /** How straight at it a player has to look, as a cosine. Backing into one for a run-up does nothing. */
  facing: 0.5,
  /** Whoever comes out of one stands this far in front of it. */
  stepOut: 112,
} as const;
