export const SHELF_TEXT = {
  offline: 'The server does not answer, so nothing was changed. Is it still running?',
  changed: 'The file was changed or deleted a moment ago, so nothing was done. Try again.',
  taken: (id: string) => `There is a map "${id}" already.`,
  broken: 'The file has errors. Open it to repair it first.',
  noTitle: 'Give it a name first.',
  copyOf: (title: string) => `${title} copy`,
} as const;
/** The id of a map whose title has no letter in it that an id can have. */
export const USUAL_ID = 'map';
/** Ids that are tried for one title, like my-map-2, before it gives up. */
export const MOST_TRIES = 99;
