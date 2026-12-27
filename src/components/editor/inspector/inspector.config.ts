import { CORNER_NAMES } from '../../../lib/editor/fields.config';
import type { NumbersField } from '../../../lib/editor/fields.types';

export const INSPECTOR_TEXT = {
  title: 'Numbers',
  several: (count: number) => `${count} selected`,
  shared: 'What you type goes into all of them.',
  nothingShared: 'These have no numbers in common.',
} as const;
/** Not in the file: what is typed here is added to where things are. */
export const MOVE_BY: NumbersField = {
  type: 'numbers', path: 'by', label: 'Move by', names: CORNER_NAMES, note: 'Adds this to where it is, exactly and without the grid.',
};
/** The commands with a button here, for one or several things. */
export const INSPECTOR_ACTIONS = [
  { command: 'duplicate', name: 'Duplicate' },
  { command: 'turn-left', name: 'Turn' },
  { command: 'mirror', name: 'Mirror' },
  { command: 'focus', name: 'Look at it' },
  { command: 'hide', name: 'Hide' },
  { command: 'lock', name: 'Lock' },
  { command: 'delete', name: 'Delete' },
] as const;
/** Also for the spawn of a stage. */
export const PLAY_STAGE = { command: 'play-stage', name: 'Play from this stage' } as const;
/** For blocks and wedges, whose corners can not be moved one by one. */
export const FREE_SHAPE = { command: 'free-shape', name: 'Make it a free shape' } as const;
/** The order of stages is the order they are played in. */
export const STAGE_ACTIONS = [
  { command: 'earlier', name: 'Play it earlier' },
  { command: 'later', name: 'Play it later' },
] as const;
