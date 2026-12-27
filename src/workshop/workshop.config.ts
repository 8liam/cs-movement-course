/** `/?play` is the site as others will see it, `/` is the editor. */
export const PLAY_QUERY = 'play';
/** Neither the game nor a text field does anything with it. */
export const SWITCH_KEY = 'F2';

export const WORKSHOP_CLASS = 'cs-movement-workshop';

export const WORKSHOP_TEXT = {
  toGame: 'Play the site (F2)',
  toEditor: 'Back to the editor (F2)',
  problems: 'Some files cannot be used',
  nothing: 'There is no map to play yet. Go back to the editor and make one.',
  offline: 'The development server does not answer. Look at the terminal, and start it again.',
} as const;
