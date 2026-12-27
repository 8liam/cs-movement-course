import { DEFAULT_TICK_RATE } from '@unsurf/cs-movement';

export const TEST_DT = 1 / DEFAULT_TICK_RATE;
export const FUZZ_SEEDS = [1, 2, 3, 4, 5, 6] as const;
export const FUZZ_SECONDS = 40;
/** How long a random key combination is held, in ticks. */
export const FUZZ_HOLD_TICKS = 40;

/** Spacing of the grid the trap finder drops the player hull onto. */
export const TRAP_GRID = 32;
/** Highest ledge a jump plus duck gets onto at 64 ticks, the lower of the two. */
export const CLIMB_FROM_GROUND = 63;
/** A swimmer at the surface hops onto ledges this far above it. */
export const CLIMB_FROM_WATER = 32;
/** How far from a ladder's face its climber may stand. */
export const LADDER_REACH = 40;
export const LAYER_STEP = 16;
/** Two faces closer than this in the same plane flicker. */
export const FLICKER_DISTANCE = 0.05;
export const FLICKER_AREA = 1;

/** How long one try at a jump may take, in seconds. */
export const ATTEMPT_SECONDS = 2.5;
/** Time in the air after which the legs come up, for the most reach. */
export const LATE_TUCK = 0.5;
/** The feet count as standing on a ledge from this far over or under its top. */
export const LANDED_WITHIN = 3;

/** The picture of the editor in a window of 1440 by 860. */
export const EDITOR_CANVAS = { width: 915, height: 784 } as const;
