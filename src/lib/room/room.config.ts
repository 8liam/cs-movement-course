import type { MovementSettings } from './room.types';

export const WALL_THICKNESS = 16;
export const FLOOR_THICKNESS = 16;
export const DOOR_WIDTH = 128;
export const DOOR_HEIGHT = 128;
/** Text floats this far off its surface so the two never flicker. */
export const LABEL_LIFT = 0.5;
export const LABEL_SIZE = 24;

/** Ticks in a second. A map has one of these. */
export const TICK_RATES = [64, 128] as const;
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
