/** Seconds into the tremor at which a hand starts. Each is another hand. */
export const HAND_STARTS = [0, 11.3, 27.9] as const;

/**
 * What keeps a hand on a mouse from being perfectly still: a few slow waves on
 * top of each other. Degrees, radians per second, and where each one starts.
 */
export const TREMOR = {
  yaw: [
    { size: 0.22, rate: 5.3, start: 0.4 },
    { size: 0.09, rate: 17.9, start: 2.1 },
    { size: 0.035, rate: 53, start: 4.4 },
  ],
  pitch: [
    { size: 0.3, rate: 4.1, start: 1.7 },
    { size: 0.1, rate: 14.3, start: 3.2 },
    { size: 0.03, rate: 47, start: 0.9 },
  ],
} as const;
