export const JOIN = {
  /** Moments that go on from move to move. */
  crowd: 24,
  /** Ways to come into the next stage: a landing on the very edge of a pad is a bad start. After the first one it looks for others for so many tries, or so many seconds of a new search. */
  arrivals: 12,
  moreTries: 400,
  moreSeconds: 1,
  /** Tries for one move before the one in front of it gets more ends to choose from. */
  tries: 1500,
  /** How often it goes back a move, for each move of a stage. */
  back: 4,
  /** Seconds for all of that in one stage. */
  fit: 6,
  /** Seconds for a new search when the known moves do not work from where a player comes in. */
  search: 20,
} as const;
