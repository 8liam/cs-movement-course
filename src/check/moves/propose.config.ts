/** Where the numbers of a new move come from. Angles are degrees, times are seconds. */
export const STRAFES = {
  /** A hand gets no more than one strafe done in this time, and a jump has at most so many. */
  each: 0.115,
  most: 6,
  shortest: 0.1,
  /** Even strafes fly furthest, uneven ones turn better. */
  even: { chance: 0.5, spread: 0.1, bend: 0.2 },
  uneven: { spread: 0.4, bend: 1 },
  /** How far the view goes to each side of the way. */
  reach: [5, 38],
} as const;

/** One long turn to one side. */
export const SPIN = { strafes: [2, 4], turn: [60, 240], end: [-40, 60], uneven: [0.7, 1.3] } as const;
export const LEAN_ANGLE = [5, 40] as const;
export const SLOPE_LINE = { points: [2, 4], aside: 0.4 } as const;
/** The view ends about where the keys push toward the landing spot. */
export const PRESTRAFE = { to: [-50, 5], turn: [25, 100], wait: [0.05, 0.6], seconds: [0.4, 1.1] } as const;

/** How much one number of a move changes at full size, as a standard deviation, and how far it may go. */
export const CHANGE = {
  /** The part of the numbers that change. */
  part: [0.2, 1],
  spot: 8,
  height: 6,
  climb: { angle: 8, pitch: [-10, 80], jumpAt: 8 },
  turn: { by: 0.04, least: 0.1 },
  line: { at: 0.08, width: 12 },
  leave: { by: 0.06, least: 0.05 },
  prestrafe: { angle: 8, wait: { by: 0.05, least: 0.02 }, seconds: { by: 0.06, least: 0.2 } },
  strafe: { seconds: 0.025, least: 0.09, past: 6 },
  tuck: { by: 0.05, least: 0.03 },
  reach: { by: 0.04, least: 0.02 },
  pitch: 6,
  wait: { by: 0.3, least: 0.05 },
  lean: 5,
  /** How often a straight run turns into a bend, or the other way round. */
  otherRun: 0.05,
  /** Only for surfers: they fly far, and land on faces that are narrow for their speed. */
  steer: { chance: 0.3, by: 0.8, least: -1, most: 2 },
} as const;
