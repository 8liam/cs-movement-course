export const CORNER_PANEL_TEXT = {
  title: 'Corners',
  start: 'Edit the corners',
  stop: 'Done',
  add: 'New corner',
  remove: 'Delete corner',
  none: 'Click a corner in the picture to type where it is.',
  becomes: 'The first change of a corner makes this a free shape.',
  several: (count: number) => `${count} corners are chosen. The arrows move them together.`,
  one: (number: number) => `Corner ${number}`,
  place: 'at',
  placeNote: 'Exactly, without the grid.',
  turned: 'This shape is turned. The numbers are those from before the turn.',
} as const;
