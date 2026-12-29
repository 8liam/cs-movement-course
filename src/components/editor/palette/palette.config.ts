import type { NewKind } from '../../../lib/editor/new-items.config';
import { TEXT_TOOL, ZONE_TOOL } from '../../../lib/editor-view/view.config';

export const KIND_NAMES = {
  block: 'Block',
  wedge: 'Wedge',
  stairs: 'Stairs',
  window: 'Window',
  column: 'Column',
  hull: 'Free shape',
  ladder: 'Ladder',
  water: 'Water',
  'ramp-left': 'Ramp left',
  'ramp-right': 'Ramp right',
  'bend-left': 'Bend left',
  'bend-right': 'Bend right',
  platform: 'Platform',
  booster: 'Booster',
  start: 'Start',
  stage: 'Stage',
  finish: 'Finish',
  reset: 'Reset',
  'floor-sign': 'Floor text',
  'wall-sign': 'Wall text',
} as const satisfies Record<NewKind, string>;

/** What each is for, when the pointer rests on it. */
export const KIND_NOTES = {
  block: 'A box to stand on or to be in the way.',
  wedge: 'A slope, highest at the side you look at.',
  stairs: 'Steps in a box, up the way you look.',
  window: 'A wall with a hole to jump through.',
  column: 'Round, or with as few as three sides.',
  hull: 'A solid with corners of its own.',
  ladder: 'Climbed from every side.',
  water: 'To swim in.',
  'ramp-left': 'A surf ramp, ridden on its left side.',
  'ramp-right': 'A surf ramp, ridden on its right side.',
  'bend-left': 'A surf ramp that turns left.',
  'bend-right': 'A surf ramp that turns right.',
  platform: 'A block that goes to and fro, and takes players along.',
  booster: 'Makes whoever touches it fast, or throws them up.',
  start: 'The clock starts when a player leaves it.',
  stage: 'A new part of the course. A fall goes back to it.',
  finish: 'Stops the clock.',
  reset: 'Sends a player back, like a fall does.',
  'floor-sign': 'Text on a floor.',
  'wall-sign': 'Text on a wall.',
} as const satisfies Record<NewKind, string>;

/** What is not simply put down: a click takes one of these tools, to draw it or to choose a place. */
export const TOOL_OF: Partial<Record<NewKind, string>> = {
  start: `${ZONE_TOOL}start`,
  stage: `${ZONE_TOOL}stage`,
  finish: `${ZONE_TOOL}finish`,
  reset: `${ZONE_TOOL}reset`,
  'floor-sign': TEXT_TOOL,
  'wall-sign': TEXT_TOOL,
};

export const PALETTE_TEXT = {
  title: 'Add',
  parts: 'Parts',
  zones: 'Zones and text',
  hint: 'Click to put it in front of you, or drag it into the map.',
  toolHint: 'Click it, then click or drag in the map.',
} as const;

/** Pixels of the pictures, and how far a press has to go before it is a drag. */
export const PICTURE = { width: 44, height: 32, rim: 2 } as const;
export const DRAG_FROM = 6;

/** Towards the eye for the pictures: from the right, above and behind, so that a ramp runs away from it. */
export const PICTURE_EYE = [0.62, 0.62, 0.78] as const;
export const PICTURE_LIGHT = [-0.35, 0.9, 0.35] as const;
export const PICTURE_COLOURS = { zone: 0.35 } as const;
