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
