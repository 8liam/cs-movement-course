/** An edge that is drawn this close to the edge of the block under it lies on it. `part` is of the size of the block. */
export const EDGE_PULL = { part: 0.25, most: 64 } as const;
/** The least side of a zone that is drawn without a grid. */
export const LEAST_SIDE = 1;
/** How high a zone gets by itself. A reset lies on the ground like a carpet, the others reach over a jump. */
export const ZONE_HEIGHTS = { start: 96, stage: 96, finish: 96, reset: 16 } as const;
