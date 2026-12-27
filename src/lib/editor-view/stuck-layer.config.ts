export const STUCK_MARK = {
  colour: [176, 32, 78],
  /** Pixels. */
  dot: 6,
  width: 3,
  rim: 6,
  dash: [9, 6],
  /** From a place to its name. */
  gap: 20,
  from: 'The bot got this far',
  to: 'It wanted to get here',
} as const;
/** Room around the two places when the camera looks at them, in units. */
export const STUCK_ROOM = 112;
/** Looked at from above, so that both are seen. In degrees. */
export const STUCK_PITCH = -30;
