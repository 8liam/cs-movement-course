import { ACCELERATE, FRICTION, KZT_SETTINGS, LADDER_SCALE_SPEED, SKZ_SETTINGS } from '@unsurf/cs-movement';
import type { Settings } from '@unsurf/cs-movement';
import type { MovementSettings, Prestrafe } from '../room/room.types';

/**
 * The rules of a run that the sandbox adds to the physics: the clock, stages,
 * gates, falls, checkpoints and the start rules. Add one whenever any of them
 * gives the same keys another result in a map with a clock. It is part of the hash of every map, so
 * old replays and boards stay with the old rules.
 */
export const RULES_VERSION = 2;
/**
 * The version of @unsurf/cs-movement that maps are played with, as their hashes, boards and replays say it. It is the
 * last one that changed what the same keys lead to in a map that could be made before. Newer versions that only add
 * something leave it alone, so that no map loses its board.
 */
export const PHYSICS_VERSION = '0.9.0';
/**
 * The exact version of @unsurf/cs-movement that is installed. A test compares it. When you raise it, prove that old
 * runs play the same, or raise PHYSICS_VERSION with it.
 */
export const LIBRARY_VERSION = '0.10.0';
/** Feet start this far above the floor so a spawn never touches it. */
export const SPAWN_LIFT = 1;
/** A jump lands level when takeoff and landing height differ by less than this. */
export const LEVEL_JUMP_TOLERANCE = 2;
/** Jump distance counts from hull edge to hull edge, like KZ servers do. */
export const JUMP_DISTANCE_HULL = 32;
/** Hops shorter than this are not worth reporting. */
export const MIN_JUMP_DISTANCE = 64;
/** A jump this soon after a landing is a hop, in seconds. By then friction has taken what the last one gained. */
export const HOP_WINDOW = 0.25;
/** The fastest a hop leaves the ground at the start: running speed. */
export const HOP_SPEED = 250;

type Feel = Required<Pick<Settings, 'kztPrestrafe' | 'simpleKz' | 'maxJumpSpeed' | 'friction' | 'accelerate' | 'ladderScaleSpeed'>>;

const STOCK_FEEL: Feel = {
  kztPrestrafe: false,
  simpleKz: false,
  maxJumpSpeed: Infinity,
  friction: FRICTION,
  accelerate: ACCELERATE,
  ladderScaleSpeed: LADDER_SCALE_SPEED,
};

/** The numbers that come with a prestrafe. Each has all of them, as the player is the same one in every map. */
const FEELS: Readonly<Record<Prestrafe, Feel>> = {
  off: STOCK_FEEL,
  free: STOCK_FEEL,
  kzt: { ...STOCK_FEEL, ...KZT_SETTINGS },
  skz: { ...STOCK_FEEL, ...SKZ_SETTINGS },
};

/** What servers of Source have when nobody sets them: sv_friction and sv_accelerate in the Source SDK 2013. Ladders climb at 200. */
const SOURCE_FEEL = { friction: 4, accelerate: 10, ladderScaleSpeed: 1 } as const satisfies Partial<Feel>;

export function feelOf({ prestrafe, game }: MovementSettings): Feel {
  return game === 'css' ? { ...FEELS[prestrafe], ...SOURCE_FEEL } : FEELS[prestrafe];
}
