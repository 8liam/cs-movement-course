/**
 * How often the board is asked for a run that was sent. The check takes about a minute, and GitHub keeps an old
 * board for five more.
 */
export const SENT_POLL_MS = 60_000;
/** After this long the answer to a run is more likely in its issue than on the board. */
export const SENT_WAIT_MS = 1_200_000;
