import type { Axis } from '../../../lib/editor/editor.types';
import type { LineUpSide } from '../../../lib/editor/line-up';

export const LINE_UP_TEXT = {
  title: 'Line up',
  spread: 'Spread',
  spreadNote: 'As much room between each two. The first and the last stay. Needs three or more.',
  note: (side: string) => `Moves all of them to the same side: ${side.toLowerCase()}, as far as the one furthest there.`,
  middleNote: 'Puts the middles of all of them in one line.',
  step: 'Line up',
  spreadStep: 'Spread evenly',
  named: (axis: string, name: string) => `${axis}: ${name}`,
} as const;
/** One row for each axis. */
export const LINE_UP_ROWS = [
  { axis: 0, name: 'X', sides: [['min', 'West'], ['middle', 'Middle'], ['max', 'East']] },
  { axis: 1, name: 'Y', sides: [['min', 'Bottom'], ['middle', 'Middle'], ['max', 'Top']] },
  { axis: 2, name: 'Z', sides: [['min', 'North'], ['middle', 'Middle'], ['max', 'South']] },
] as const satisfies readonly { readonly axis: Axis; readonly name: string; readonly sides: readonly (readonly [LineUpSide, string])[] }[];
/** Two things have the same room between them already. */
export const LEAST_SPREAD = 3;
