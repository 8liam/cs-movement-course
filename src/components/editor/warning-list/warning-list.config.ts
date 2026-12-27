export const WARNING_LIST_TEXT = {
  none: 'No warnings',
  some: (count: number) => (count === 1 ? '1 warning' : `${count} warnings`),
  label: 'Worth a look',
  note: 'You can save and play all the same.',
  empty: 'Nothing here needs a look.',
  map: 'The map',
  draw: { start: 'Draw a start', finish: 'Draw a finish' },
  more: (count: number) => `And ${count} more.`,
} as const;
/** Lines that are made. Whoever has more begins with these. */
export const MOST_WARNINGS = 100;
