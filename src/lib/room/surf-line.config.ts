export const START = { length: 400, width: 480, spawnBack: 80 } as const;
export const WALL_TOP = 640;
/** Space between the course and the walls of the hall. */
export const HALL_MARGIN = 500;
export const WALL_BELOW = 700;
/** The start and finish zones are this high. */
export const ZONE_HEIGHT = 96;
/** Falls that no reset zone catches end this far under the lowest edge of the stage. */
export const FALL_ROOM = 320;
/** Heights over the foot of the walls: where falls end in any case, and where the mist closes. */
export const DEPTHS = { kill: 200, mistTop: 400, mistBottom: 100 } as const;
/** A floor that sends players back does so this far over it. */
export const FLOOR_REACH = 16;
export const SIGN = { size: 40, padSize: 64 } as const;
export const FINISH_SIGN = 'FINISH';
/**
 * The wall behind a stone. Feet may be up to 36 over the stone in its hole.
 * Someone who flies past without a hop falls more than that on the way to the next one, and a hop from the one before is higher there.
 */
export const WINDOW = { depth: 16, beside: 40, height: 108, reach: { side: 800, up: 900, down: 700 } } as const;
/** How far the walls across ramps go, unless the plan says otherwise. */
export const KEYHOLE_REACH = { left: 900, right: 900, up: 900, down: 700 } as const;
