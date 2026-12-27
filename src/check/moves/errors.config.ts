/** A person's errors, as standard deviations. Every play gets new ones. */
export const ERRORS = {
  /** Seconds that a key or a sweep of the mouse is early or late. */
  timing: 0.015,
  /** Degrees that the view ends beside where it should. */
  aim: 1.5,
  /** Part of the speed, before every move. */
  speed: 0.01,
  /** Units that a player stands beside where they should, before every move. */
  place: 1,
  /** Units to the side of the line to a takeoff, or of the line on a slope. */
  line: 3,
} as const;

/** How fast a player is when a late key moves the spot it happens at, in units per second. */
export const PACE = { run: 250, climb: 250 } as const;
/** No sweep gets shorter than this by an error. */
export const SHORTEST_SWEEP = 0.06;
