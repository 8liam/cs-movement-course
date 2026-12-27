import type { Field } from './fields.types';

/** What the form begins with: the step is as long as what is copied. */
export const FIRST_COUNT = 4;
/** More copies than this in one go are a mistake in typing. */
export const MOST_COPIES = 1000;
/** Things of a preview that are drawn. The numbers say how many there will be. */
export const MOST_GHOSTS = 300;

export const COPY_TEXT = {
  step: (count: number) => (count === 1 ? 'Add 1 copy' : `Add ${count} copies`),
  nothing: 'Select what to repeat first.',
  count: `The number of copies is a whole number from 1 to ${MOST_COPIES}.`,
  spot: 'Without a step or a turn all copies would be in one place. Type how far the next one goes.',
} as const;

export const COPY_FIELDS: readonly Field[] = [
  { type: 'number', path: 'count', label: 'Copies', unit: 'new ones', step: 1, note: 'How many are added. What is selected stays.' },
  { type: 'numbers', path: 'by', label: 'Step', names: ['X', 'Y', 'Z'], note: 'From one to the next. The dot on the first copy pulls it.' },
  { type: 'number', path: 'turn', label: 'Turn each', unit: 'degrees', step: 15, note: 'Each copy is turned this much more than the one before it, to the left.' },
  { type: 'flag', path: 'isRound', label: 'Go in a round', fallback: false, note: 'The step turns along with the copies, for a circle or a spiral.' },
];
