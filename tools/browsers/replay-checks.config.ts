export const RANDOM_PLAY = {
  ticks: 3840,
  tickRate: 64,
  /** Degrees for one count of the mouse, at a sensitivity of 1.7. */
  unit: 0.0374,
  seed: 11,
  /** How often the keys change, for each tick. */
  changes: 0.08,
  /** The widest turn in a tick, in counts to either side together. */
  most: 160,
  /** Every key without the two for checkpoints. */
  keys: 127,
} as const;

/** Maps that are also played by the player of Counter-Strike: Source. */
export const SOURCE_PLAY = { maps: ['surf', 'bhop', 'kz'], tickRates: [66, 100] } as const;
