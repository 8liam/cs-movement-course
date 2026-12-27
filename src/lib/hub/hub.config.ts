import type { Mode } from '../room/room.types';

export const HUB_WALL_HEIGHT = 288;
/** From the middle of one portal to the next. */
export const PORTAL_SPACING = 192;
/** At least this much wall beside the outer portals. */
export const HUB_MARGIN = 128;
/** The hall is never narrower than this from its middle to a wall. */
export const HUB_LEAST_HALF = 512;

/** Over a portal: the name of the map. Over all portals of a wall: what they have in common. */
export const PORTAL_SIGN = { y: 152, size: 26 } as const;
export const WALL_SIGN = { y: 228, size: 56 } as const;

/** The sign on a wall, by the mode of the maps behind it. */
export const HUB_SIGNS = { bhop: 'BHOP', surf: 'SURF', kz: 'KZ', none: 'MORE' } as const satisfies Record<Mode | 'none', string>;
/** The key that leads from a map back to the hub. */
export const HUB_KEY = 'KeyH';
export const HUB_HINT = 'H in a map leads back here.';
export const HUB_KEYS = 'WASD move   SPACE jump   C duck   R restart';
/** Where the keys are painted, in front of the boxes. */
export const HUB_KEYS_SIGN = { z: 112, size: 26 } as const;
/** From the back wall to where a player stands. */
export const HUB_SPAWN_BACK = 192;
export const HUB_KILL_Y = -256;
/** Far under the floor: the hall has no pit. */
export const HUB_MIST = { top: -256, bottom: -512 } as const;

/** Heights worth knowing. A plain jump tops out near 55, a duck jump near 64. */
export const HUB_BOXES = [
  { height: 18, label: '18  WALK' },
  { height: 54, label: '54  JUMP' },
  { height: 62, label: '62  JUMP + DUCK' },
] as const;
export const HUB_BOX_SIZE = 96;
export const HUB_BOX_SIGN_SIZE = 14;
