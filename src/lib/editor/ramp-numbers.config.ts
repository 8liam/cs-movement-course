/** The numbers of a ramp that a hand can pull. */
export const RAMP_KEYS = ['length', 'turn', 'fall', 'fallAtEnd', 'width', 'back', 'steepness', 'yaw'] as const;
export type RampKey = (typeof RAMP_KEYS)[number];

/** Degrees between the stops of a bend and of the direction, and what the fall and the steepness go up and down by. */
export const BEND_STEP = 5;
export const WAY_STEP = 15;
export const SLOPE_STEP = 0.05;
/** Without snapping it still stops somewhere when it can go no further. */
export const FREE_STEPS = { degrees: 0.1, slope: 0.001, units: 0.01 } as const;

/** Said beside the pointer when a number stops before the hand does. */
export const RAMP_STOPS = {
  tooShort: (turn: string, least: number) => `A bend of ${turn}° needs a length of ${least} or more`,
  mostTurn: (length: string, most: number) => `With a length of ${length} it bends ${most}° at most`,
  mostWidth: (most: string) => `The bend has room for ${most} at most. A longer ramp has more`,
  atLeast: (least: number) => `${least} is the least`,
  atMost: (most: number) => `${most} is the most`,
} as const;
/** What the format warns about, as soon as a hand gets there. */
export const RAMP_WARNINGS = {
  bend: (face: string) => `Warning: bends toward the ${face} side, where players ride. It throws them off`,
  steepness: 'Warning: close to 1.02, the steepest that can be stood on',
} as const;
