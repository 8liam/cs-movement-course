export const MENU_TEXT = {
  play: 'Play',
  resume: 'Resume',
  hub: 'Hub',
  settings: 'Settings',
  close: 'Close',
  controls: 'Controls',
  lockBusy: 'The browser is still letting go of the mouse. Click again in a second.',
  lockRefused: 'This page cannot take the mouse here. Open it in a browser tab of its own.',
} as const;

export const DRAWER_ID = 'menu-settings';

type Control = readonly [keys: string, does: string];

/** Only where there is one. */
export const HUB_CONTROL: Control = ['H', 'back to the hub'];

export const CONTROLS: readonly Control[] = [
  ['WASD', 'move'],
  ['Space, wheel', 'jump'],
  ['Ctrl, Cmd, C', 'duck'],
  ['Shift', 'walk'],
  ['R', 'restart'],
  ['1', 'checkpoint, in KZ'],
  ['2', 'teleport to it'],
  ['V', 'watch the best run'],
  ['G', 'strafe trainer'],
  ['Esc', 'this menu'],
];
