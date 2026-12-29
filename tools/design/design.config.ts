/** CSS that takes its sizes and colours from `src/client/tokens.css`. One line for each file. */
export const CHECKED_FILES = [
  'src/client/client.css',
] as const;

/**
 * Not checked, with the reason. `src/editor/editor.css` and the viewer come into the list above when they have moved to
 * the tokens.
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
];

/** The properties that take a token. */
export const SIZED = /^(?:padding|margin|gap|row-gap|column-gap|border(?:-[a-z]+)*-radius|font|font-size|box-shadow)(?:-[a-z]+)*$/;
