/**
 * Least share of tries that work for `easy`, and the share under which it is `hard`.
 * What lies between says little: there two seeds can give very different shares.
 */
export const HARDNESS = { easy: 0.8, hard: 0.02 } as const;
