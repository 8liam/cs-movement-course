/** Pixels that the end of the way of a platform is pulled, and the arrow of a booster. */
export const END_PULL = { dx: 90, dy: -40 } as const;
export const AIM_PULL = { dx: 10, dy: -120 } as const;
/** Milliseconds that a platform is watched. */
export const WATCHED = 1200;
/** The map with both, how high a player only gets with the booster, and the height of the ledge it leads to. */
export const LIFTS = { map: 'bhop-lifts', inTheAir: 120, ledge: 160 } as const;
