export const MEASURE_TOOL = 'measure';
export const MEASURE_TEXT = {
  name: 'Measure',
  first: 'Click or drag from one point to another. It snaps to corners and edges. Alt: any place. Esc to stop.',
  second: 'Click the second point. Esc takes back the first.',
  again: 'Click to measure again. Esc takes it away.',
  corner: 'Corner',
  edge: 'Edge',
  square: 'Edge, straight across',
  across: (units: string) => `Across ${units}`,
  up: (units: string) => `Up ${units}`,
  down: (units: string) => `Down ${units}`,
  total: (units: string) => `Total ${units}`,
} as const;
/** Pixels. */
export const MEASURE_SIZES = { corner: 11, edge: 8, dot: 4, ring: 9 } as const;
/** Around the pointer, to find what it is right beside. */
export const LOOK_AROUND = 8;
