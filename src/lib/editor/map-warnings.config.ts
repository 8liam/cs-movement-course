export const WARNING_TIMES = {
  /** Milliseconds from the last change until the map is looked at. */
  rest: 250,
  /** Where a look takes long, the rest before the next one is this many times as long. */
  share: 8,
  most: 4000,
} as const;
