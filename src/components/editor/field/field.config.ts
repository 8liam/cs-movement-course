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
/** Decimals that are shown. What stands in the file has them all. */
export const SHOWN_PLACES = 4;
