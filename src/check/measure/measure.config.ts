export const MEASURE = {
  /** More searches for ways through a stage, once one is known: seconds of each, and seconds that it goes on after its first way. */
  learn: { seconds: 20, more: 3 },
  /** Searches for easy ways: seconds for each move of the way. */
  ease: { each: 0.6, least: 4, most: 15 },
  /** The same way again, piece by piece. A piece with a move that works less often than `poor` is solved again together with the one before, up to so many moves. */
  pieces: {
    each: 2, least: 3, most: 8, poor: 0.75, longest: 8,
  },
  /** Ways below this share after two attempts stay hard, whatever comes of more work, so they are left as they are. */
  hopeless: 0.001,
  tune: {
    each: 0.3,
    least: 2,
    most: 6,
    /** How many ways the first rounds compare. After those a single one is left, and each thread takes a part of it. */
    ways: [6, 3],
    /** A part with fewer moves than this is not worth a thread of its own. */
    alone: 3,
    /** Stops after so many rounds in a row that did not make the way this much easier. */
    idle: 3,
    gain: 1.03,
    rounds: 12,
    /** After so many rounds a way below this share is given up: it would stay hard. */
    hopeless: { after: 4, share: 0.002 },
  },
  /** A way that works this often with the large errors of the practice needs no more tuning. After the tuning a little less will do. */
  enough: 0.85,
  fine: 0.65,
} as const;
