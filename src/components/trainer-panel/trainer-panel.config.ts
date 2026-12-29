import type { Mistake } from '../../lib/trainer/strafe-trainer.config';

export const TRAINER_TEXT = {
  waiting: 'Jump to begin',
  sync: (percent: string) => `${percent}% sync`,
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
