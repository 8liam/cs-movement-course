/** CSS that takes its sizes and colours from `src/client/tokens.css`. One line for each file. */
export const CHECKED_FILES = [
  'src/client/client.css',
  'src/editor/editor.css',
] as const;

/**
 * Not checked, with the reason. The viewer comes into the list above when it has moved to the tokens.
 */
export const UNCHECKED_FILES = {
  'src/client/tokens.css': 'The tokens are made here.',
  'src/client/hud.css': 'The owner keeps the look of what is drawn over the game while somebody plays.',
} as const;

export interface Exception {
  readonly property: string;
  readonly value: string;
  readonly reason: string;
}

/** Values that are allowed as they are. */
export const EXCEPTIONS: readonly Exception[] = [
  { property: 'margin-left', value: '-1px', reason: 'Two choices beside each other share one line.' },
  { property: '--axis-x', value: '#cd3234', reason: 'The red of the X arrow in the picture of the map.' },
  { property: '--axis-y', value: '#268c3e', reason: 'The green of the Y arrow.' },
  { property: '--axis-z', value: '#2868de', reason: 'The blue of the Z arrow.' },
  {
    property: 'box-shadow',
    value: 'var(--glass-rim), var(--glass-shade)',
    reason: 'The note over a map that is tried out is of the glass of the HUD.',
  },
];

/** The properties that take a token. */
export const SIZED = /^(?:padding|margin|gap|row-gap|column-gap|border(?:-[a-z]+)*-radius|font|font-size|box-shadow)(?:-[a-z]+)*$/;
