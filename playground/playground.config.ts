export const PLAYGROUND_TITLE = 'Playground';
export const ROOMS_QUERY = 'rooms';
/** One map file, and several with a hub. */
export const MAP_QUERY = 'map';
export const MAPS_QUERY = 'maps';

/** The page that builds rooms over and over and counts what stays on the graphics card. */
export const LEAK_CHECK = {
  rebuilds: 200,
  /** Every so many rebuilds the whole map is set again, with its shadows. */
  wholeMapEvery: 10,
  size: { width: 640, height: 360 },
  fov: 90,
} as const;
