/** Away from where the hops land, so that nobody gets to the finish. */
export const HOP_AWAY = '600';
/** The way of the empty bhop map: W, and Space from here on. */
export const FIRST_JUMP = -118;
/** Milliseconds until a pretended check with a stage or two is over. */
export const CHECK_WAIT = 10_000;
/** Two corners of a stage on the first hop, a bit inside of its edges, and where a player jumps off it. */
export const STAGE = { from: [-55, 0, -255], to: [55, 0, -370], jump: -350 } as const;
