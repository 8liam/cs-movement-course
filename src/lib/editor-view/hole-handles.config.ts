import type { HoleGrip } from '../editor/hole-shape';

export const HOLE_TEXT = {
  step: 'Hole',
  edge: 'Pull this edge of the hole. At the end of the wall it makes a doorway. Alt: no snapping.',
  edgeLabel: 'Edge of the hole',
  corner: 'Pull this corner of the hole. Alt: no snapping.',
  cornerLabel: 'Corner of the hole',
  whole: 'Move the hole. Alt: no snapping.',
  wholeLabel: 'Move the hole',
  size: (across: string, up: string) => `Hole ${across} x ${up}`,
  place: (across: string, up: string) => `From ${across} across, ${up} up`,
} as const;
export const HOLE_GRIPS: readonly HoleGrip[] = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
/** Of the height of the hole: where it is held to move all of it. In the middle are the arrows of the wall. */
export const WHOLE_AT = 0.2;
/** Units a hole keeps when nothing snaps. */
export const LEAST_HOLE = 1;
/** Pixels between two dots, or there is only one of them. */
export const HOLE_ROOM = 22;
