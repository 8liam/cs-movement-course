/** Milliseconds. */
export const SAVE_TIMES = {
  /** From the last change to saving by itself. */
  rest: 1200,
  /** From the last change to the copy in the browser. */
  draft: 250,
  /** Until it is tried again when nobody answered. */
  retry: 4000,
} as const;

export const DRAFT_PREFIX = 'cs-movement-course.draft.';

export const SAVE_TEXT = {
  offline: 'The server does not answer. Is it still running? Your work is kept in this browser and saved when it is back.',
  refused: 'The map was turned down.',
  changed: 'The file was changed outside the editor.',
  gone: 'The file was deleted outside the editor.',
} as const;
