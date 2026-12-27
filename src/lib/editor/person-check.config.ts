/** Seconds a search may take: the first one, and the longest of those after it. Each is twice as long as the one before. */
export const PATIENCE = { first: 60, most: 600 } as const;
/** Threads that are left for the page and the rest of the computer, and how many the check takes at most. */
export const THREADS = { spare: 2, least: 1, most: 6 } as const;
export const FIRST_SEED = 1;

export const PERSON_CHECK_TEXT = {
  notLoaded: 'The check did not start. Is the server still running?',
  broke: (reason: string) => `The check broke off: ${reason}`,
  notMeasured: 'This could not be measured this time. Try it again.',
} as const;
