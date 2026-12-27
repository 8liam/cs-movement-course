import type { MapZone } from '../map-file/map-file.types';
import type { CameraMode } from './camera';

export const ZONE_TOOL_TEXT = {
  start: 'Drag over the floor where players start. A click covers a whole block.',
  stage: 'Drag over the floor where the next stage begins. A click covers a whole block.',
  finish: 'Drag over the floor where players finish. A click covers a whole block.',
  reset: 'Drag over what sends a player back. A click covers a whole block.',
} as const satisfies Record<MapZone['type'], string>;
export const DRAW_TEXT = {
  standing: 'Drag from its bottom to its top.',
  again: 'Shift: draw several. Esc: stop.',
  several: (count: number, type: string) => `There are ${count} ${type} zones now, and each of them counts. Delete the one you do not need.`,
  height: 'Pull the green dot on its top to change the height.',
  text: 'Click a floor or a wall to write on it. Esc: stop.',
  noSurface: 'Text needs a floor or a wall. Click one.',
  tool: 'Text',
} as const;
/** What can be written on in each view. */
export const SEEN_FROM = { free: null, top: 'floor-sign', front: 'wall-sign', side: 'wall-sign' } as const satisfies Record<CameraMode, 'floor-sign' | 'wall-sign' | null>;
/** Further away than this, in units, nobody means to draw on the ground. */
export const DRAW_REACH = 12_000;
/** Zones of a kind that is usually there once. */
export const USUALLY_ONE: readonly MapZone['type'][] = ['start', 'finish'];
/** How much the drawn box covers. */
export const DRAWN_COVER = 0.16;
