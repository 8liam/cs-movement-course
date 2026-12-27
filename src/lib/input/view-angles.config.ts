import { DEFAULT_SETTINGS } from '@unsurf/cs-movement';

/** The sensitivity setting of the game. */
export const SENSITIVITY_RANGE = { min: 0.1, max: 8, step: 0.05 } as const;
/** Degrees that one count of the mouse turns at sensitivity 1. */
export const DEGREES_PER_COUNT = DEFAULT_SETTINGS.mYaw;
/** What that setting can make of one count. A run on a board has a unit in here. */
export const UNIT_RANGE = {
  min: SENSITIVITY_RANGE.min * DEGREES_PER_COUNT,
  max: SENSITIVITY_RANGE.max * DEGREES_PER_COUNT,
} as const;

/**
 * The most counts one tick can turn. No hand gets near it. It keeps the size of
 * every number in a replay known.
 */
export const MAX_TURN = 2 ** 24;
