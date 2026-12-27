export const HUNT = {
  /** Longest single search of a stage, in seconds. After that another one starts over with other random numbers. */
  longest: 45,
  /** A single search takes at most this part of the patience, and of the turn of its stage when there are many. */
  part: 0.5,
  /** Searches of one seed keep this distance from those of the next. */
  seeds: 1000,
} as const;
