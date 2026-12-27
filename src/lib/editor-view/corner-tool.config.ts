export const CORNER_TOOL = 'corners';
export const CORNER_TOOL_TEXT = {
  name: 'Corners',
  hint: 'Drag a corner, an edge or a side. Click to choose, V for a new corner, Delete to take one away, Esc to stop.',
  chosen: 'Drag an arrow, or type the numbers on the right. Shift and click for more corners.',
  noShape: 'Click a free shape. Only those have corners of their own. Esc to stop.',
  corner: (number: number) => `Corner ${number}`,
  edge: 'Edge',
  side: 'Side',
} as const;
/** Pixels: from how far away an edge is grabbed, and the dots of corners in front and behind. */
export const CORNER_SIZES = { edgeReach: 6, dot: 5, dotBehind: 3 } as const;
/** How much of what is behind it a side covers, when the pointer is on it and when it is chosen. */
export const SIDE_COVER = { hot: 0.3, chosen: 0.18 } as const;
/** Numbers beside this many chosen corners at most, or they hide the shape. */
export const MOST_NUMBERS = 4;
/** Without a grid a corner still stops somewhere when it can go no further. */
export const FREE_CORNER_STEP = 0.125;
