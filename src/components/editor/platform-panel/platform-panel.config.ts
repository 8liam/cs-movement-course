export const PLATFORM_TEXT = {
  title: 'Moving platforms',
  play: 'Play',
  stop: 'Stop',
  start: 'Back to the start',
  time: 'Time',
  now: (seconds: string) => `${seconds} s`,
  facts: (speed: number, round: string) => `Goes ${speed} units a second. There and back takes ${round} s.`,
  several: 'All platforms of the map move, as they would after the spawn.',
} as const;
/** Parts of a second that the slider stops at. */
export const TIME_STEP = 0.05;
