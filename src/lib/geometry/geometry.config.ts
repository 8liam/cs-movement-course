/** Two points or planes closer than this are the same one. */
export const MERGE_EPSILON = 1e-4;
/**
 * Bevels are left out where a plane has the same normal, down to 0.00001 degrees, which is a little more
 * than what rounding does. Over the length of a whole map that is 0.01 units. A bevel that is any further off
 * counts: without it a player is stopped in the air beside the edge of a large solid, or stops dead at the
 * seam between two ramp pieces.
 */
export const SAME_NORMAL_EPSILON = 1e-14;
/** A cross product shorter than this comes from points on one line. */
export const DEGENERATE_LENGTH = 1e-6;
/** A solid has at least this many sides. */
export const LEAST_FACES = 4;
export const DEGREES_PER_TURN = 90;
export const HALF_TURN = 180;
export const FULL_TURN = 360;

/** Exact cosine and sine per quarter turn, so turned walls stay on whole units. */
export const TURN_COS = [1, 0, -1, 0] as const;
export const TURN_SIN = [0, 1, 0, -1] as const;
/** Three directions span space when the box between them is larger than this. Less, and they lie in one plane. */
export const SPREAD_EPSILON = 1e-6;
