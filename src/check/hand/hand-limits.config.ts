/** What a good player can do. No run that the check gives out may do more. */
export const HUMAN = {
  /** Seconds a strafe key stays down, at least. */
  press: 0.05,
  /** Degrees per second that the view turns, at most. */
  flick: 600,
  strafesPerJump: 7,
  /** For flights that last longer than a jump. */
  strafesPerSecond: 9,
} as const;
