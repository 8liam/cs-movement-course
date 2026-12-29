import type { NumberField } from '../../../lib/editor/fields.types';

export const STAGE_LIST_TEXT = {
  title: 'Stages',
  none: 'A stage is a new part of the course. A fall goes back to it, and not to the start.',
  draw: 'Draw a stage',
  earlier: 'Earlier',
  later: 'Later',
  play: 'Play',
  playOf: (number: number) => `Play from stage ${number}`,
  earlierOf: (number: number) => `Play stage ${number} earlier`,
  laterOf: (number: number) => `Play stage ${number} later`,
  order: 'Change the order',
  fall: (number: number) => `Fallen below in stage ${number}`,
} as const;
/** The same number as in the panel of the stage. */
export const FALL_FIELD: NumberField = {
  type: 'number', path: 'fallsBelow', label: 'Fallen below', fallback: 'as the map', note: 'Feet under this height go back to the spawn of this stage. Empty: the height of the map.',
};
export const ARROWS = { earlier: '↑', later: '↓' } as const;
