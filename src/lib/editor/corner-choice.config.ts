export const CORNER_STEPS = { move: 'Move a corner', add: 'New corner', remove: 'Delete a corner' } as const;
export const CORNER_TEXT = {
  noShape: 'Select one block, wedge or free shape first. Its corners can be moved one by one.',
  noCorner: 'Click a corner first.',
  most: (most: number) => `A shape can have ${most} corners at most.`,
  least: (least: number) => `A solid needs at least ${least} corners, so this one has to stay.`,
} as const;
