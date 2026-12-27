import type { MapFile } from './map-file.types';

type Content = Pick<MapFile, 'parts' | 'zones'>;

/** Where every new map begins. */
export const START = {
  spawn: { at: [0, 0, 64], yaw: 0 },
  parts: [{ id: 'start-pad', name: 'Start', type: 'block', min: [-128, -16, -128], max: [128, 0, 128], surface: 'start' }],
  zones: [{ id: 'start', type: 'start', min: [-128, 0, -128], max: [128, 96, 128] }],
} as const satisfies Content & Pick<MapFile, 'spawn'>;

/** What follows the start in each mode: one part to begin with, and a finish behind it. */
export const FIRST_PARTS = {
  bhop: {
    parts: [
      { id: 'hop-1', name: 'First hop', type: 'block', min: [-64, -16, -376], max: [64, 0, -248] },
      { id: 'finish-pad', name: 'Finish', type: 'block', min: [-128, -16, -752], max: [128, 0, -496], surface: 'goal' },
    ],
    zones: [{ id: 'finish', type: 'finish', min: [-128, 0, -752], max: [128, 96, -496] }],
  },
  surf: {
    parts: [
      { id: 'ramp-1', name: 'First ramp', type: 'ramp', at: [-90, -16, -152], yaw: 0, face: 'right', length: 1200, fall: 0.35, width: 320, steepness: 1.25 },
      { id: 'finish-pad', name: 'Finish', type: 'block', min: [-512, -1016, -2800], max: [768, -1000, -1500], surface: 'goal' },
    ],
    zones: [{ id: 'finish', type: 'finish', min: [-512, -1000, -2800], max: [768, -872, -1500] }],
  },
  kz: {
    parts: [
      { id: 'step-1', name: 'First jump', type: 'block', min: [-64, 24, -328], max: [64, 48, -200] },
      { id: 'finish-pad', name: 'Finish', type: 'block', min: [-128, 72, -680], max: [128, 96, -424], surface: 'goal' },
    ],
    zones: [{ id: 'finish', type: 'finish', min: [-128, 96, -680], max: [128, 192, -424] }],
  },
} as const satisfies Record<MapFile['mode'], Content>;

export const EMPTY_TITLE = 'New map';
