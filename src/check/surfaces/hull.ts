import { HULL_DUCK_HEIGHT, HULL_HALF_WIDTH, vec3 } from '@unsurf/cs-movement';

/** The box of a crouched player, measured from the feet. */
export const DUCK_MINS = vec3(-HULL_HALF_WIDTH, 0, -HULL_HALF_WIDTH);
export const DUCK_MAXS = vec3(HULL_HALF_WIDTH, HULL_DUCK_HEIGHT, HULL_HALF_WIDTH);
