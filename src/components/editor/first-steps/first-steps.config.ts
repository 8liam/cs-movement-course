export const FIRST_STEPS_TEXT = {
  title: 'First steps',
  skip: 'Skip',
  close: 'Close',
  done: 'done',
  end: 'That is all it takes. Draw stages under "Zones and text", and find every key under "Help", at the bottom.',
} as const;
/** In the order most people take them. Each is ticked when it is done, whatever the order. */
export const FIRST_STEPS = [
  { id: 'place', text: 'Click a part on the left, like "Block"' },
  { id: 'move', text: 'Drag it to where you want it' },
  { id: 'play', text: 'Press P to play' },
  { id: 'back', text: 'Press P again to come back' },
] as const;
export type FirstStep = (typeof FIRST_STEPS)[number]['id'];
/** Where the browser remembers that someone has done or skipped them. */
export const FIRST_STEPS_KEY = 'cs-movement-editor-first-steps';
/** A map with more parts than a new one has is not someone's first. */
export const FIRST_STEPS_PARTS = 4;
/** Milliseconds the last line stays. */
export const FIRST_STEPS_END = 12_000;
