import type { RampKey } from '../editor/ramp-numbers.config';

/** Beside the pointer on a handle, and what undo calls the step. */
export const RAMP_LABELS = {
  length: 'Length',
  turn: 'Bend',
  fall: 'Fall',
  fallAtEnd: 'Fall at the end',
  width: 'Width',
  back: 'Back',
  steepness: 'Steepness',
  yaw: 'Direction',
} as const satisfies Record<RampKey, string>;

/** For the bottom of the page. */
export const RAMP_HINTS = {
  length: 'Pull the end out or in. Alt: no snapping.',
  turn: 'Pull the end to the left or right to bend the ramp. Alt: any angle.',
  fall: 'Pull the end up or down. Alt: no snapping.',
  fallAtEnd: 'Tilt the end up or down, so that the ramp sags or arches. Alt: no snapping.',
  width: 'Pull the foot of the ridden side out or in. Alt: no snapping.',
  back: 'Pull the back of the ramp out or in. Alt: no snapping.',
  steepness: 'Pull the foot up for a flatter side, or down for a steeper one. Alt: no snapping.',
  yaw: 'Turn the ramp around its start, in steps of 15 degrees. Alt: any angle.',
} as const satisfies Record<RampKey, string>;

/** Pixels from the point an arrow belongs to: where it begins and where it ends. */
export const RAMP_ARROWS = {
  length: { from: 14, to: 52 },
  fall: { from: 14, to: 52 },
  fallAtEnd: { from: 60, to: 104 },
  width: { from: 6, to: 44 },
  back: { from: 6, to: 44 },
  steepness: { from: 6, to: 44 },
  yaw: { from: 0, to: 56 },
} as const satisfies Record<Exclude<RampKey, 'turn'>, { readonly from: number; readonly to: number }>;

/** Where along the ridge the handles of the cross-section are, from 0 to 1. They need room beside each other. */
export const RAMP_SHARES = { width: 0.5, back: 0.5, steepness: 0.25 } as const;
/** Of the length: when the end is closer to the start than this, as after a full circle, it is pulled along its own way. */
export const LEAST_CHORD = 0.2;
/** Pixels of the dot at the end of the ridge. */
export const BEND_DOT = 6;
