/** What shared links show, on every site that knows the size. */
export const PICTURE = {
  width: 1200,
  height: 630,
  /** Bytes. Lower quality is tried until it fits. */
  limit: 150_000,
  qualities: [0.9, 0.84, 0.78, 0.7, 0.6, 0.5, 0.4],
  /** Drawn larger and made smaller, for clean edges. */
  scale: 2,
} as const;

/** How views are tried and compared. */
export const VIEW_CHOICE = {
  fov: 62,
  /** Shares of the picture without the map in them. The title is at the bottom. */
  margins: { left: 0.05, right: 0.05, top: 0.06, bottom: 0.3 },
  yaws: 16,
  pitches: [-18, -28, -40],
  /** Shares of the map to fit into the picture, counted from the start. */
  parts: [1, 0.6, 0.35, 0.2],
  /** The least things in such a part. */
  leastThings: 6,
  /** Most things that are looked for in each view. */
  things: 160,
  /** Seen this large, as a share of the height, a thing counts in full. */
  largeEnough: 0.1,
  /** Larger than this it is in the way of the others, and takes away as much as so many things are worth. */
  tooLarge: 0.75,
  inTheWay: 4,
  /** More than 1 likes few large things better than many small ones. */
  sizePower: 1.4,
  /** Units in front of the camera that have to be free. */
  free: 160,
  /** From where the light comes, things look better. */
  light: 0.25,
  /** What a thing behind the title takes away, as a share of what it would be worth. */
  hidden: 0.7,
  /** The same for one that is cut off by the edge of the picture. */
  cutOff: 0.5,
  start: 0.15,
  /** The view of a player at the start, for a map that nobody can look into. */
  fallback: { fov: 90, height: 64, pitch: -8 },
  /** Of the things. Below it the fallback is better. */
  leastSeen: 0.05,
} as const;

/** What is written on a picture, in its pixels. */
export const LETTERING = {
  font: '"Barlow Condensed", "Arial Narrow", "Noto Sans", "Noto Sans CJK SC", sans-serif',
  weight: 600,
  left: 56,
  bottom: 56,
  /** Sizes of the title, the largest that fits. On two lines from `twoLines` down. */
  title: { sizes: [128, 116, 104, 94, 84, 74, 64, 56], twoLines: 84, lines: 2, width: 1088, lineHeight: 0.94 },
  about: { size: 38, gap: 36 },
  chip: { height: 46, padding: 16, radius: 12, gap: 16 },
  name: { size: 30 },
} as const;

/** The look of the menu of the game: cool glass over a grey world. */
export const COLOURS = {
  ink: '#0d1b2e',
  soft: '#22344b',
  chip: ['#2870e2', '#1558cf'],
  chipText: '#ffffff',
  /** Laid over the world by multiplying, from the top left to the bottom right. */
  tint: ['#f6f9ff', '#bcd3f3'],
  /** Under the letters, from clear to nearly solid. */
  glass: ['rgba(226, 237, 252, 0)', 'rgba(226, 237, 252, 0.86)', 'rgba(226, 237, 252, 0.97)'],
  /** Where that begins and is nearly solid, as shares of the height. */
  glassAt: [0.48, 0.76],
} as const;

export const MODE_NAMES = { bhop: 'Bhop', surf: 'Surf', kz: 'KZ' } as const;
export const PRODUCT = 'cs-movement';
