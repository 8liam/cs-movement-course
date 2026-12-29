import type { Mistake } from '../../lib/trainer/strafe-trainer.config';
import type { Unmeasured } from '../../lib/trainer/strafe-trainer.types';

export const TRAINER_TEXT = {
  waiting: 'Jump to begin',
  sync: 'sync',
  gain: 'gain',
  hop: (pre: string, takeoff: string) => `pre ${pre}  takeoff ${takeoff}`,
  jump: (pre: string) => `pre ${pre}`,
  /** The bars are of the jump that goes on, and the numbers of the one before it. */
  strafes: (count: number) => `Last: ${count} strafe${count === 1 ? '' : 's'}`,
} as const;

/** How long a hint stays after the landing, in seconds. */
export const HINT_SECONDS = 4;

export const HINTS = {
  slow: 'Turn faster',
  fast: 'Turn more slowly',
  'wrong-left': 'You pressed A but turned right',
  'wrong-right': 'You pressed D but turned left',
  forward: 'Let go of W in the air',
  back: 'Let go of S in the air',
  both: 'You held A and D together',
  none: 'Hold A or D and turn the same way',
} as const satisfies Record<Mistake, string>;

/** Where no strafes are counted. */
export const UNMEASURED = {
  surf: 'Not counted on a ramp',
  ladder: 'Not counted on a ladder',
  water: 'Not counted in water',
} as const satisfies Record<Unmeasured, string>;

export const BARS = {
  width: 236,
  height: 40,
  /** For the letter under a bar. */
  letters: 14,
  gap: 4,
  /** A bar is never wider than this. */
  widest: 40,
  /** The least height of a filled bar, so that a strafe without any gain is still seen. */
  least: 2,
  font: "600 13px 'Barlow Condensed', 'Arial Narrow', sans-serif",
  names: { left: 'A', right: 'D' },
  empty: 'rgba(20, 60, 120, 0.14)',
  ink: '#22344b',
  good: '#1558cf',
  /** Under this share of what was possible, a bar is drawn in the other colour. */
  weakUnder: 0.4,
  weak: '#c2571a',
  /** Between two drawings, in seconds. */
  interval: 1 / 30,
} as const;
