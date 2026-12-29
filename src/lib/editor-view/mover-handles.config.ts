export const MOVER_LABELS = { end: 'End of its way', endUp: 'Higher or lower', aim: 'Push up or down' } as const;

/** For the bottom of the page. */
export const MOVER_HINTS = {
  end: 'Drag the end of its way. The time stays, so a longer way is faster. Alt: no snapping.',
  endUp: 'Pull the end of its way up or down. Alt: no snapping.',
  aim: 'Turn the push up or down, in steps of 15 degrees. Alt: any angle.',
} as const;

export const MOVER_NOTES = {
  speed: (speed: string) => `${speed} units a second`,
  pitch: (pitch: string) => `Pushes up ${pitch}°`,
} as const;

/** Pixels: of the dot at the end, of the arrow over it, and of the one that says where a booster pushes. */
export const MOVER_HANDLE = { dot: 6, from: 14, to: 52, aim: 84 } as const;

/** The way of a platform: how strong it is drawn when the platform is selected, and when it is not. */
export const WAY_LOOK = { width: 1.5, dash: [7, 6], isSelected: 0.9, isNot: 0.4, end: 0.55, most: 60 } as const;
