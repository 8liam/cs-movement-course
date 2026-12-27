/** A face that is flatter than this can be stood on. The library uses the same number. */
export const STANDABLE = 0.7;
/** Steeper than this is a wall and no ramp. */
export const STEEPEST = 0.1;

/** Tops this close to one plane and to each other are one floor. */
export const SAME = { normal: 0.9999, height: 0.5, touch: 1 } as const;

/** Two parts of a ridge that belong together. */
export const RIDGE = {
  /** Units between the end of one and the start of the next. */
  gap: 2,
  /** Least dot product of their normals. A bend is cut into many small steps. */
  normal: 0.9,
  /** A bend that turns this much more or less in one unit of length begins a new slope, in degrees per unit. */
  bend: 0.02,
  /** Shorter ridges and narrower faces are trimmings on walls. */
  shortest: 96,
  narrowest: 24,
  /** Longer slopes are cut into parts of about this length. */
  part: 700,
} as const;

/** Where a player may be put to see if there is room. */
export const SPOTS = {
  /** Units between two spots on a floor, at least. Large floors get a coarser net. */
  step: 12,
  most: 500,
  /** How far feet may hang over an edge. The hull is 16 wide on each side. */
  overhang: 14,
  /** Units over the surface. */
  lift: 1.5,
  /** Along a slope and across it. */
  along: 48,
  across: 24,
  /** Heights between two spots on a ladder. */
  rungs: 32,
  /** Feet stand this far from the face of a ladder. */
  reach: 17,
} as const;
