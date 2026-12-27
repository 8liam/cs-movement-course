/** Half the width of the hall. */
export const HALF_WIDTH = 640;
export const HALL = { bottom: -1100, top: 700, end: -4500 } as const;
export const KILL_Y = -800;
export const MIST = { top: -640, bottom: -960 } as const;

export const START = { length: 320, halfWidth: 160, spawnZ: -96 } as const;
export const ZONE_HEIGHT = 128;
export const DEPTH = 32;

/** Hops from the start to the pool. The gaps go from edge to edge. */
export const HOPS = { gaps: [104, 112, 120, 128], width: 128, length: 112, sway: 24 } as const;
/** The jump onto the near side of the pool. */
export const LAST_GAP = 128;

export const POOL = {
  halfWidth: 160,
  near: 224,
  length: 400,
  floor: -160,
  bed: -128,
  surface: -16,
  wall: 16,
} as const;

/** The wall at the end of the pool, with a ladder up to its top. */
export const TOWER = { top: 160, length: 280 } as const;
export const LADDER = { halfWidth: 32, depth: 8, bottom: -96 } as const;

/** Measured from the far edge of the tower. */
export const RAMP = {
  gap: 64,
  aside: -140,
  up: 40,
  shape: { face: 'right', length: 1400, fall: 0.12, turn: 0, width: 420, steepness: 1.3 },
} as const;

export const FINISH = { gap: 80, length: 512, halfWidth: 400, top: -420 } as const;
export const SIGN = { start: 40, small: 24, finish: 72 } as const;
