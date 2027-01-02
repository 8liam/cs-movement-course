import type { MovementSettings } from './room.types';

export const WALL_THICKNESS = 16;
export const FLOOR_THICKNESS = 16;
export const DOOR_WIDTH = 128;
export const DOOR_HEIGHT = 128;
/** Text floats this far off its surface so the two never flicker. */
export const LABEL_LIFT = 0.5;
export const LABEL_SIZE = 24;

/** What players call the tick rate of a server. A map has one of these. `perSecond` says how many ticks that is. */
export const TICK_RATES = [64, 66, 100, 128] as const;
/** A tick of Source takes a whole number of milliseconds. What is called 66 takes 15. */
export const TICKS_PER_SECOND = { 64: 64, 66: 200 / 3, 100: 100, 128: 128 } as const satisfies Record<(typeof TICK_RATES)[number], number>;
/** Of a map that says nothing. */
export const DEFAULT_TICK_RATE = 128;

/** What a map is about. */
export const MODES = ['bhop', 'surf', 'kz'] as const;

/** The id of the generated hall. No map may use it. */
export const HUB_ID = 'hub';

/** Auto-bhop servers: strong air control, no speed cap. */
export const FREE_MOVEMENT = {
  airAccelerate: 100,
  autobhop: true,
  bhopSpeedClamp: false,
  prestrafe: 'free',
  stamina: false,
} as const satisfies MovementSettings;

/** What surf timers let a player start with. */
export const SURF_PRESPEED = 260;

/**
 * KSF, the surf servers of Counter-Strike: Source. Players report the 150. KSF does not publish its settings, so
 * the rest is what Source servers have by default and what surf timers set.
 */
export const KSF_MOVEMENT = {
  ...FREE_MOVEMENT,
  airAccelerate: 150,
  game: 'css',
} as const satisfies MovementSettings;
/** Most of the KSF servers. Two of them have 100. */
export const KSF_TICK_RATE = 66;

/** The library's defaults, tuned like a KZ server. */
export const KZ_MOVEMENT = {
  airAccelerate: 100,
  autobhop: true,
  bhopSpeedClamp: true,
  prestrafe: 'free',
  stamina: false,
} as const satisfies MovementSettings;

/** KZTimer with auto bhop: hops keep up to 380 u/s, ladders climb at 200, and the ground has its friction and acceleration. */
export const KZT_MOVEMENT = {
  airAccelerate: 100,
  autobhop: true,
  bhopSpeedClamp: false,
  prestrafe: 'kzt',
  stamina: false,
} as const satisfies MovementSettings;

/** SimpleKZ with auto bhop: a hop at 300 leaves with 260, ladders climb at 200, and the ground has its acceleration. */
export const SKZ_MOVEMENT = {
  airAccelerate: 100,
  autobhop: true,
  bhopSpeedClamp: false,
  prestrafe: 'skz',
  stamina: false,
} as const satisfies MovementSettings;

/** What a stock CS:GO server runs. GOKZ calls it Vanilla. */
export const STOCK_MOVEMENT = {
  airAccelerate: 12,
  autobhop: false,
  bhopSpeedClamp: true,
  prestrafe: 'off',
  stamina: true,
} as const satisfies MovementSettings;
