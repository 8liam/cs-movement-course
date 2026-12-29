import type { HelpKeys, HelpRow } from './help.types';

export const HELP_TEXT = {
  title: 'Help',
  close: 'Close',
  or: 'or',
  first: 'Start with these',
  more: 'More',
} as const;

function mouse(text: string, does: string, ...caps: readonly string[]): HelpRow {
  return { keys: [{ caps, text }], does };
}

/** What a first map needs. A word in it is the id of a command. Five go into a column. */
export const FIRST_HELP: readonly (HelpRow | string)[] = [
  mouse('Right button', 'Hold it to look around. Fly with W A S D, up with E, down with Q'),
  mouse('Wheel', 'Go closer or further'),
  mouse('Click', 'Select. Again in the same place: what is behind it'),
  mouse('Drag a part', 'Move it'),
  mouse('Drag a dot', 'Change its size'),
  'play',
  'undo',
  'duplicate',
  'delete',
  'focus',
];

/** The rest, by what somebody wants to do. Commands that are in none of them come last, so that none is missing. */
export const HELP_TASKS: readonly { readonly title: string; readonly rows: readonly (HelpRow | string)[] }[] = [
  {
    title: 'Look around',
    rows: ['view-free', 'view-top', 'view-front', 'view-side', 'zones', 'measure', mouse('Middle button', 'Push the picture along'), mouse('while you fly', 'Faster. The wheel sets how fast', 'Shift')],
  },
  {
    title: 'Select',
    rows: [mouse('click', 'Add to the selection, or take out of it', 'Shift'), mouse('Drag on nothing', 'Select everything that is wholly inside the box'), 'select-all', 'select-none', 'hide', 'show-all', 'lock', 'unlock-all'],
  },
  {
    title: 'Move and turn',
    rows: ['nudge-up', 'nudge-higher', mouse('Drag the ring', 'Turn it'), 'turn-left', 'turn-right', 'mirror', 'mirror-depth', mouse('while dragging', 'No snapping to the grid', 'Alt'), 'grid-smaller', 'grid-larger'],
  },
  { title: 'Copy', rows: ['copy', 'cut', 'paste', 'paste-there', 'copies'] },
  { title: 'Build', rows: ['draw-zone', 'draw-text', 'corners', 'corner-new', 'chain', 'chain-bend', 'earlier', 'later'] },
  { title: 'Play, save and share', rows: ['play-here', 'check', 'publish', 'save', 'redo', 'help'] },
];

/** How keys are written. On a Mac the command key stands for Ctrl. */
export const KEY_NAMES: Readonly<Record<string, string>> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  PageUp: 'Page Up', PageDown: 'Page Down', Escape: 'Esc', Delete: 'Del', Backspace: 'Backspace',
  BracketLeft: '[', BracketRight: ']',
};
export const COMMAND_KEY = { mac: 'Cmd', other: 'Ctrl' } as const;
/** Between the keys that a command shows in place of its own. They stand beside each other. */
export const SHOWN_KEYS_BREAK = ', ';
export const NO_KEYS: readonly HelpKeys[] = [];
