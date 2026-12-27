/** Behind the ridge a ramp is thin. */
export const BACK_WIDTH = 40;
/** Degrees. A ramp that bends less than this is straight: over 1,000 units it would be off by less than 0.01. */
export const LEAST_TURN = 0.001;
/** No side of a piece is shorter than this. */
export const LEAST_PIECE = 0.01;
/** Lengths and turns that are proposed have this many steps in a unit. */
export const PROPOSAL_STEPS = 100;
/** Bends are made of straight pieces that turn this much, in degrees. */
export const PIECE_TURN = 2.5;
/** The same up and down, as a change of the fall. */
export const PIECE_FALL = 0.05;
