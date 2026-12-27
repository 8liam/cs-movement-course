export const FIELD_TEXT = {
  mixed: 'differ',
  notNumber: 'Type a number, or a sum like 256 + 16.',
  mixedChoice: 'They differ',
  part: (label: string, name: string) => `${label}, ${name}`,
} as const;
/** The value of the entry that stands for several different ones. */
export const MIXED = '*';
/** Shift and an arrow key go this many steps. */
export const LARGE_STEP = 10;
/** Decimals that are shown at most. What stands in the file has them all, and a field shows them while it is used. */
export const SHOWN_PLACES = 4;
/** How many digits fit into a field that is alone in its line, and into one of two or three. */
export const DIGITS = { alone: 8, beside: 5 } as const;
/** A point and a minus are narrower than a digit. */
export const NARROW = { point: 0.5, minus: 0.7 } as const;
