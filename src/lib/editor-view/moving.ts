import type { Point } from '../geometry/geometry.types';
import { subtract } from '../geometry/vector';
import { anchorOf } from '../editor/bounds';
import type { ThingKey } from '../editor/editor.types';
import { slide } from '../editor/exact';
import { moveThing } from '../editor/move-thing';
import { keyOf, withThings } from '../editor/things';
import { meetPlane, reachAlong } from './aim';
import { movedText } from './numbers';
import type { EditorCamera } from './camera';
import type { Dragging, Pointer, ToolContext } from './tool.types';
import { STEP_NAMES } from './view.config';

/** Flatter than this a line of sight meets the ground too far away to move something there. */
const LEAST_SIGHT = 0.16;
const STAY: Point = [0, 0, 0];

/**
 * Moves what is selected along with the pointer. `wantedBy` says how far the pointer went, or null while
 * that can not be told. What is put on the grid is the anchor of `lead`, and all others go along.
 */
export function startMove({ editor, gridFor }: ToolContext, wantedBy: (pointer: Pointer) => Point | null, lead?: ThingKey): Dragging {
  const things = editor.movable();
  const [first] = things;
  const leading = things.find((thing) => keyOf(thing) === lead) ?? first;
  const anchor = leading === undefined ? STAY : anchorOf(leading);
  const drag = editor.startDrag(STEP_NAMES.move);
  let by = STAY;
  return {
    move: (pointer) => {
      const wanted = wantedBy(pointer);
      if (wanted === null) return;
      const grid = gridFor(pointer);
      const next: Point = [slide(anchor[0], wanted[0], grid), slide(anchor[1], wanted[1], grid), slide(anchor[2], wanted[2], grid)];
      if (next.every((value, axis) => value === by[axis])) return;
      if (drag.update((map) => withThings(map, things.map((thing) => moveThing(thing, next))))) by = next;
    },
    end: drag.end,
    cancel: drag.cancel,
    note: () => movedText(by),
  };
}

/** How far the pointer goes along a line through `origin`. */
export function alongAxis(pointer: Pointer, origin: Point, axis: Point): (pointer: Pointer) => Point | null {
  const start = reachAlong(pointer.ray, origin, axis) ?? 0;
  return ({ ray }) => {
    const reach = reachAlong(ray, origin, axis);
    return reach === null ? null : [axis[0] * (reach - start), axis[1] * (reach - start), axis[2] * (reach - start)];
  };
}

/** How far the pointer goes on a plane through `origin`. */
export function onPlane(pointer: Pointer, origin: Point, normal: Point): (pointer: Pointer) => Point | null {
  const start = meetPlane(pointer.ray, origin, normal) ?? origin;
  return ({ ray }) => {
    const at = meetPlane(ray, origin, normal);
    if (at === null) return null;
    const [x, y, z] = subtract(at, start);
    // What is left over along the normal is only rounding.
    return [normal[0] === 0 ? x : 0, normal[1] === 0 ? y : 0, normal[2] === 0 ? z : 0];
  };
}

/** The plane that something is moved on by grabbing it: the ground, or upright when the ground is seen from the side. */
export function planeFor(camera: EditorCamera, along: Point): Point {
  const { ahead } = camera.axes();
  if (camera.isFlat) return ahead;
  if (Math.abs(along[1]) > LEAST_SIGHT) return [0, 1, 0];
  return Math.abs(ahead[0]) > Math.abs(ahead[2]) ? [1, 0, 0] : [0, 0, 1];
}
