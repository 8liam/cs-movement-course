export const PLAYGROUND_TITLE = 'Playground';
export const ROOMS_QUERY = 'rooms';
/** One map file, and several with a hub. */
export const MAP_QUERY = 'map';
export const MAPS_QUERY = 'maps';
/** A repository with boards. */
export const BOARD_QUERY = 'board';
/** One in the editor. */
export const EDIT_QUERY = 'edit';
/** What is edited stays in the tab, so that a reload shows it again. */
export const EDIT_STORAGE = 'cs-movement-course.playground.';
/** An address like `?edit=new-surf` begins with an empty map of that mode. */
export const NEW_PREFIX = 'new-';
/** `?edit=none` is a project without a map, and `?edit=broken` one with a file that has errors. */
export const NO_MAPS = 'none';
export const BROKEN_MAP = 'broken';
/** `?edit=bhop&checker=pretend` has one that plays with a script, and `none` has no check. Without it, it is that of the package. */
export const CHECKER_QUERY = 'checker';
export const CHECKERS = { pretend: 'pretend', slow: 'slow', none: 'none' } as const;
/** `?edit=1000` has this many blocks, for measuring. */
export const FIELD = { columns: 25, space: 192, size: 128, height: 16, rise: 8 } as const;

/** The page that builds rooms over and over and counts what stays on the graphics card. */
export const LEAK_CHECK = {
  rebuilds: 200,
  /** Every so many rebuilds the whole map is set again, with its shadows. */
  wholeMapEvery: 10,
  size: { width: 640, height: 360 },
  fov: 90,
} as const;
