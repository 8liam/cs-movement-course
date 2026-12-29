/** A wall or a ceiling belongs to the shell of a map when it is at its edge and at least so much of a side. */
export const SHELL = {
  /** Units from the edge. Walls overlap at the corners. */
  edge: 64,
  /** Share of the side that it covers, along each of the two ways. */
  cover: 0.5,
  /** Thinner than this share of the map. */
  thin: 0.1,
  /** Units between a wall and a sign on it. */
  sign: 16,
} as const;
