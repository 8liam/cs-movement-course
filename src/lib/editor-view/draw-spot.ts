import type { Box, Point } from '../geometry/geometry.types';
import { dot, length, subtract } from '../geometry/vector';
import { laidPart, middleOf } from '../editor/bounds';
import type { MapEditor } from '../editor/map-editor';
import { pointOn } from '../editor/pick';
import type { Hit, Ray } from '../editor/pick';
import { meetPlane } from './aim';
import { DRAW_REACH } from './draw-tools.config';
import type { Pointer, ToolContext } from './tool.types';
import { FLAT_START } from './view.config';

/** Where a hand that draws put down its pen. */
export interface DrawSpot {
  readonly at: Point;
  /** The part it lies on, or that is closest. */
  readonly near: Box | null;
  /** Is it on the flat top of that part? */
  readonly isOnTop: boolean;
}

/** How far a number is from a span. */
function outside(value: number, low: number, high: number): number {
  return Math.max(low - value, 0, value - high);
}

/** From a line of sight to a box, roughly: to the part of the box that is closest to where the line passes its middle. */
function gapTo(ray: Ray, box: Box, isFlat: boolean): number {
  const reach = dot(subtract(middleOf(box), ray.from), ray.along);
  const [x, y, z] = pointOn(ray, isFlat ? reach : Math.max(0, reach));
  return length([outside(x, box.min[0], box.max[0]), outside(y, box.min[1], box.max[1]), outside(z, box.min[2], box.max[2])]);
}

/** The part next to a line of sight that meets none. */
function closestPart({ map, hidden }: MapEditor, ray: Ray, isFlat: boolean): Box | null {
  let best: { readonly box: Box; readonly gap: number } | null = null;
  for (const part of map.parts) {
    if (hidden.has(part.id)) continue;
    const { bounds } = laidPart(part);
    const gap = gapTo(ray, bounds, isFlat);
    if (best === null || gap < best.gap) best = { box: bounds, gap };
  }
  return best?.box ?? null;
}

/** The place of a hit. The lines of a flat view begin far in front of the map. */
export function placeOf({ isFlat }: { readonly isFlat: boolean }, { ray }: Pointer, { distance }: Hit): Point {
  return pointOn(ray, isFlat ? distance - FLAT_START : distance);
}

function partUnder({ hitsAt }: ToolContext, pointer: Pointer): Hit | undefined {
  return hitsAt(pointer).find(({ thing }) => thing.kind === 'part');
}

/**
 * On the surface under the pointer, or over nothing at the height of the closest part. With `under` that is
 * so far under this part. Null when it points at the sky.
 */
export function floorSpot(context: ToolContext, pointer: Pointer, under: number | null): DrawSpot | null {
  const { editor, camera } = context;
  const hit = partUnder(context, pointer);
  if (hit?.thing.kind === 'part' && (camera.isFlat || hit.distance <= DRAW_REACH)) {
    const { bounds } = laidPart(hit.thing.item);
    const at = placeOf(camera, pointer, hit);
    // A flat top is the same height everywhere, whatever the line of sight says after the comma.
    const isOnTop = hit.normal[1] === 1;
    const isHighest = isOnTop && Math.abs(at[1] - bounds.max[1]) < 1e-3;
    return { at: isHighest ? [at[0], bounds.max[1], at[2]] : at, near: bounds, isOnTop: isHighest };
  }
  const near = closestPart(editor, pointer.ray, camera.isFlat);
  const height = under === null ? (near?.max[1] ?? 0) : (near?.min[1] ?? 0) - under;
  const at = meetPlane(pointer.ray, [0, height, 0], [0, 1, 0]);
  if (at === null || (!camera.isFlat && !isAhead(pointer.ray, at))) return null;
  return { at: [at[0], height, at[2]], near, isOnTop: false };
}

function isAhead({ from, along }: Ray, at: Point): boolean {
  const reach = dot(subtract(at, from), along);
  return reach > 0 && reach <= DRAW_REACH;
}

/** In a view from the front or the side, beside the part that is under the pointer or closest to it. */
export function standingSpot(context: ToolContext, pointer: Pointer): DrawSpot {
  const { editor } = context;
  const hit = partUnder(context, pointer);
  const near = hit?.thing.kind === 'part' ? laidPart(hit.thing.item).bounds : closestPart(editor, pointer.ray, true);
  return { at: pointer.ray.from, near, isOnTop: false };
}

/** The corners of the bottom of a box, in order around it. */
export function floorCorners({ min: [left, floor, back], max: [right, , front] }: Box): readonly Point[] {
  return [[left, floor, back], [right, floor, back], [right, floor, front], [left, floor, front]];
}
