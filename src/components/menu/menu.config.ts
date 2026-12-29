import type { Mode } from '../../lib/room/room.types';

export const MENU_TEXT = {
  play: 'Play',
  resume: 'Resume',
  hub: 'Back to the hub',
  settings: 'Settings and keys',
  close: 'Close',
  by: (author: string) => ` by ${author}`,
  lockBusy: 'The browser is still letting go of the mouse. Click again in a second.',
  lockRefused: 'This page cannot take the mouse here. Open it in a browser tab of its own.',
} as const;

export const DRAWER_ID = 'menu-settings';

/** What a player reads under the title. */
export const KINDS = { bhop: 'Bhop map', surf: 'Surf map', kz: 'KZ map', none: 'Map' } as const satisfies Record<Mode | 'none', string>;
