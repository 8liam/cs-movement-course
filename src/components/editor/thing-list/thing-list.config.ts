export const LIST_TEXT = {
  title: 'In this map',
  find: 'Find by name, id or kind',
  none: 'Nothing has a name like that.',
  parts: 'Parts',
  zones: 'Zones',
  signs: 'Text',
  hide: 'Hide',
  show: 'Show',
  lock: 'Lock',
  unlock: 'Unlock',
  hidden: 'hidden',
  locked: 'locked',
  count: (shown: number, all: number) => (shown === all ? String(all) : `${shown} of ${all}`),
} as const;

/** Pixels. All rows have the same height, so only those in sight are made. */
export const ROW_HEIGHT = 24;
/** More rows than fit are made on both sides, so that scrolling shows no holes. */
export const SPARE_ROWS = 6;

/** 16 by 16 paths for the two buttons of a row. */
export const ICONS = {
  eye: 'M1.5 8S4 3.7 8 3.7 14.5 8 14.5 8 12 12.3 8 12.3 1.5 8 1.5 8ZM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  lock: 'M4 7.5V5.5a4 4 0 0 1 8 0v2M3 7.5h10v6H3Z',
  open: 'M4 7.5V5.5a4 4 0 0 1 7.5-2M3 7.5h10v6H3Z',
} as const;
