import type { Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { add, subtract } from '../geometry/vector';
import type { PartOf } from '../map-file/map-file.types';
import { wallSize } from '../map-file/part-checks';
import { middleOf } from './bounds';
import { minus, plus, slide } from './exact';

export type WindowPart = PartOf<'window'>;
type Across = WindowPart['hole']['min'];

/** Which edges of the hole a hand holds: -1 for the low one, 1 for the high one, 0 for none, along each of the two ways. */
export type HoleGrip = readonly [across: -1 | 0 | 1, up: -1 | 0 | 1];
/** All four at once. */
export const WHOLE_HOLE = 'whole';

/** A place on the wall, `depth` from 0 to 1 through it, in the map. */
export function onWall(part: WindowPart, [across, up]: readonly [number, number], depth: number): Point {
  const { min, max, yaw = 0 } = part;
  const { isAlongX } = wallSize(part);
  const thick = isAlongX ? 2 : 0;
  const deep = min[thick] + (max[thick] - min[thick]) * depth;
  const at: Point = isAlongX ? [min[0] + across, min[1] + up, deep] : [deep, min[1] + up, min[2] + across];
  const middle = middleOf(part);
  return yaw === 0 ? at : add(middle, turnerOf(yaw)(subtract(at, middle)));
}

/** The ways across and through the wall, in the map. */
export function wallWays(part: WindowPart): { readonly across: Point; readonly through: Point } {
  const turn = turnerOf(part.yaw ?? 0);
  return wallSize(part).isAlongX ? { across: turn([1, 0, 0]), through: turn([0, 0, 1]) } : { across: turn([0, 0, 1]), through: turn([1, 0, 0]) };
}

/** Where the two ways of the hole begin in the map, so that its edges come to lie on the grid. */
function startsOf(part: WindowPart): Across {
  // Those of a turned wall are not on the grid. There the hole is, counted from the end of the wall.
  if (part.yaw !== undefined) return [0, part.min[1]];
  return [part.min[wallSize(part).isAlongX ? 0 : 2], part.min[1]];
}

/**
 * The wall with its hole pulled by so much. An edge stops at the end of the wall, which makes a doorway, and
 * one step before the edge across from it.
 */
export function pullHole(part: WindowPart, grip: HoleGrip | typeof WHOLE_HOLE, by: Across, grid: number | null, least: number): WindowPart {
  const { hole } = part;
  const { size } = wallSize(part);
  const starts = startsOf(part);
  const min: [number, number] = [...hole.min];
  const max: [number, number] = [...hole.max];
  for (const way of [0, 1] as const) {
    const held = grip === WHOLE_HOLE ? WHOLE_HOLE : grip[way];
    if (held === 0) continue;
    const from = held === 1 ? hole.max[way] : hole.min[way];
    const moved = slide(plus(starts[way], from), by[way], grid);
    if (held === WHOLE_HOLE) {
      const room = Math.max(minus(0, hole.min[way]), Math.min(minus(size[way], hole.max[way]), moved));
      min[way] = plus(hole.min[way], room);
      max[way] = plus(hole.max[way], room);
    } else if (held === 1) max[way] = Math.min(size[way], Math.max(plus(hole.min[way], least), plus(from, moved)));
    else min[way] = Math.max(0, Math.min(minus(hole.max[way], least), plus(from, moved)));
  }
  return { ...part, hole: { min, max } };
}
