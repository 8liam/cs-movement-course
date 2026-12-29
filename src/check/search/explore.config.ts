export const EXPLORE = {
  /** Moments closer to each other than this are one: units, height, radians of heading, speed, and in how many parts the round of a platform is cut. */
  bin: { side: 24, height: 30, heading: 0.5, speed: 40, phases: 8 },
  /** Most different moments kept for each place. */
  most: 300,
  /** Tries in a row for one way out of a place. */
  batch: 12,
  /** A way loses its turn to others after this many tries. */
  patience: 200,
  /** Of the usual turns, for ways to somewhere that was reached before, and half of that when they work often. */
  known: 0.25,
  enough: 100,
  /** A closest miss of this many units halves the turns of a way that never worked. It always keeps the least. */
  near: 24,
  least: 0.02,
  /** Changes the moves before one that never works: after so many tries, how often, how many moves back, and how often a later one changes too. */
  dig: { after: 300, until: 20, chance: 0.6, depths: [1, 1, 2, 2, 3, 4], later: 0.3 },
  /** How often it changes a move that worked or came close instead of thinking of a new one. */
  learn: 0.6,
  /** How often that change starts from the same moment. */
  same: 0.5,
  lessons: { works: 80, misses: 40 },
  /** How much it changes a move, from almost nothing to a lot. Small changes come more often. */
  change: { size: [0.05, 1.2], power: 1.5 },
  /** How often a move starts from any moment and not from the most hopeful of a few, and what a unit of speed counts for in that. */
  any: 0.5,
  fast: 1e-3,
  /** How often it stands still on a floor after a landing, and the speed it has to have. */
  rest: { chance: 0.25, speed: 40 },
  /** Fastest flick, in degrees per second. */
  turnRate: 580,
  /** Longest move, in seconds: a run-up and a jump, or a long ride. */
  seconds: { flight: 5, ride: 9 },
  /** A move that aimed elsewhere may have dipped this far below the surface that it ended on. Played again, it still counts. */
  dip: 256,
  /** Moments looked at to say which ways out of a place are worth a try. */
  probes: 16,
  /** Looks again when there are this many times as many. */
  lookAgain: 1.2,
  /** A search for easy moves: how often it starts from a move that worked before, how many moments it picks the best of, and how fast ways lose their turns that cost more than the best one. */
  careful: { taught: 0.35, of: 6, spread: 1.5, least: 0.03, hope: 0.2, same: 1e-9 },
} as const;

/** Standing still before the next move, and coming down after a spawn or a gate. */
export const STAND = { seconds: 0.6, lowest: -Infinity, turnRate: EXPLORE.turnRate } as const;
export const LAND = { seconds: 2, lowest: -Infinity, turnRate: EXPLORE.turnRate } as const;
