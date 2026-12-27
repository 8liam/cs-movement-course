export const HELP_TEXT = {
  title: 'Keys and mouse',
  close: 'Close',
  mouse: 'Mouse',
} as const;

export const MOUSE_HELP = [
  ['Click', 'Select. Again in the same place: what is behind it'],
  ['Shift click', 'Add to the selection, or take out of it'],
  ['Drag on nothing', 'Select everything that is wholly inside the box'],
  ['Drag what is selected', 'Move it. Also with the arrows and squares around it'],
  ['Drag a dot', 'Pull one side of it'],
  ['Drag the ring', 'Turn it'],
  ['Alt while dragging', 'No snapping to the grid'],
  ['Right button', 'Look around. With W A S D fly, Q down, E up, Shift faster'],
  ['Wheel', 'Closer or further. While looking around: how fast you fly'],
  ['Middle button', 'Push the picture along'],
] as const satisfies readonly (readonly [string, string])[];

/** How keys are written. On a Mac the command key stands for Ctrl. */
export const KEY_NAMES: Readonly<Record<string, string>> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  PageUp: 'Page Up', PageDown: 'Page Down', Escape: 'Esc', Delete: 'Del', Backspace: 'Backspace',
  BracketLeft: '[', BracketRight: ']',
};
export const COMMAND_KEY = { mac: 'Cmd', other: 'Ctrl' } as const;
