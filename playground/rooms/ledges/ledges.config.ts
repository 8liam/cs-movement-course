import type { Ledge } from '../../../src/lib/room/ledge';

export const HALL = { halfWidth: 320, end: -1100, top: 512 } as const;
export const KILL_Y = -256;
/** Under the floor: there is no pit here. */
export const MIST = { top: -256, bottom: -512 } as const;
export const START = { length: 256, spawnZ: -96 } as const;
export const ZONE_HEIGHT = 96;
export const SIGN = { start: 40, finish: 24 } as const;

/** Each one a duck jump higher than the last. */
export const LEDGES: readonly Ledge[] = [
  { x: [-128, 128], z: [-560, -400], top: 60, bottom: 0, surface: 'block' },
  { x: [-128, 128], z: [-720, -560], top: 120, bottom: 0, surface: 'block' },
  { x: [-128, 128], z: [-880, -720], top: 180, bottom: 0, surface: 'goal' },
];
