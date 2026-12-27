export const PERSON = {
  /**
   * How large the errors are while it looks for an easy way, and in the plays that
   * count. Larger ones in the search tell a good way from a lucky one much sooner.
   */
  errors: { practice: 1.5, score: 1 },
  /** Plays with errors that say how much one move costs in the search. */
  quick: 8,
  /** Different moments kept after each move of a route that is tuned. */
  crowd: 60,
  /** Moves ahead that a changed one is judged by, itself included. */
  window: 3,
  /** A change is played more and more often, and is out as soon as its share is this much below the old one. */
  compare: [
    { plays: 10, slack: 0.3 },
    { plays: 32, slack: 0.1 },
    { plays: 100, slack: 0 },
  ],
  /** What each move on the way counts for, next to 1 for the last. */
  partly: 0.02,
  /** Turns of a move are this less its share. */
  turns: 1.05,
  /** How often a change leaves out a move that only goes about on one floor, and how often it is a new idea where a move never works. */
  drop: 0.4,
  fresher: 0.4,
  /** How often a change goes to the next move as well, or to the one before a move that fails. */
  also: 0.2,
  /** How often a change starts or stops standing still after a move. */
  rest: 0.15,
  /** Looks at the whole route again after this many changes that were kept. */
  refresh: 6,
  /** The search for one piece of a way between two rests. */
  piece: {
    /** Plays of an idea that works once, how many ideas are tuned, and how many rounds of ideas and tuning there are at most. */
    plays: 12,
    ideas: 3,
    rounds: 5,
    /** The part of each round for ideas. */
    search: 0.5,
    /** How often an idea is a change of what worked before, and tries for each move of one. */
    known: 0.6,
    tries: 8,
    change: [0.05, 1],
    /** The share of each move that is easy enough to stop. After the first round a piece with a move below the other one gets no more time. */
    easy: 0.95,
    hopeless: 0.1,
  },
  /** How much a change changes: mostly a little. */
  change: { size: [0.05, 0.9], power: 1.5 },
  /** Fresh plays of each move after tuning, and for the final number. */
  fresh: 200,
  plays: 600,
} as const;

/** The search over the ways that are known. */
export const EASE = {
  /** Seconds between two looks at which moves are on the easiest ways. */
  weighEvery: 0.5,
  /** Ways that get a first score, and the ones that come back. */
  compared: 12,
  kept: 3,
} as const;
