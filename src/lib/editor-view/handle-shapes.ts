import type { Point } from '../geometry/geometry.types';
import { add, scale } from '../geometry/vector';
import { boundsOfAll, middleOf } from '../editor/bounds';
import type { Axis } from '../editor/editor.types';
import type { EditorCamera, Projected, Spot } from './camera';
import type { Pen } from './pen';
import type { ToolContext } from './tool.types';
import { COLOURS, HANDLE } from './view.config';
import type { Colour } from './view.config';

/** Where the handles are drawn around: the middle of what can be moved. */
export interface Centre {
  readonly at: Point;
  readonly spot: Projected;
  /** Half of the size along each axis. */
  readonly half: Point;
  /** Units for one pixel there. */
  readonly units: number;
}

export function centreOf({ editor, camera }: ToolContext): Centre | null {
  const box = boundsOfAll(editor.movable());
  if (box === null) return null;
  const at = middleOf(box);
  const spot = camera.project(at);
  if (spot === null) return null;
  const half = scale([box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]], 0.5);
  return { at, spot, half, units: camera.unitsPerPixel(spot.depth) };
}

export function unitAlong(axis: Axis): Point {
  return [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0];
}

/** The places on the canvas of points of the map, or null when one of them is behind the camera. */
export function spotsOf(camera: EditorCamera, points: readonly Point[]): readonly Spot[] | null {
  const spots: Spot[] = [];
  for (const point of points) {
    const spot = camera.project(point);
    if (spot === null) return null;
    spots.push(spot);
  }
  return spots;
}

export function between(a: Point, b: Point, way: number): Point {
  return add(a, scale([b[0] - a[0], b[1] - a[1], b[2] - a[2]], way));
}

export function gapBetween(a: Spot, b: Spot): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Further on along an arrow, by so many pixels. */
export function pastTip(tail: Spot, tip: Spot, by: number, aside = 0): Spot {
  const length = Math.max(1, gapBetween(tail, tip));
  const [dx, dy] = [(tip.x - tail.x) / length, (tip.y - tail.y) / length];
  return { x: tip.x + dx * by - dy * aside, y: tip.y + dy * by + dx * aside };
}

export function drawArrow(pen: Pen, tail: Spot, tip: Spot, colour: Colour, isHot: boolean): void {
  const wide = HANDLE.arrowHead / 2 + (isHot ? 1.5 : 0);
  const [neck, width] = [pastTip(tail, tip, -HANDLE.arrowHead), isHot ? 5 : 3];
  // A pale rim, to be seen on a dark ramp as well.
  pen.path([tail, neck], { colour: COLOURS.paper, width: width + 3, cover: 0.8 }, false);
  pen.path([pastTip(tail, tip, 2), pastTip(tail, tip, -HANDLE.arrowHead, wide), pastTip(tail, tip, -HANDLE.arrowHead, -wide)], { colour: COLOURS.paper, width: 3, cover: 0.8 }, true);
  pen.path([tail, neck], { colour, width }, false);
  pen.area([pastTip(tail, tip, 2), pastTip(tail, tip, -HANDLE.arrowHead, wide), pastTip(tail, tip, -HANDLE.arrowHead, -wide)], colour);
}

/** An arrow is made this many times longer at most, where it is seen from close to its end. */
const MOST_STRETCH = 3;
/** Seen from closer to its end than this, an arrow is a point and can not be pulled. */
const LEAST_SEEN = 0.12;

/**
 * Two points of the map on the way from `at` along `way`, so many pixels from it on the canvas. Null when
 * the way points at the eye.
 */
export function awayFrom({ camera }: ToolContext, at: Point, way: Point, from: number, to: number): { readonly tail: Point; readonly tip: Point } | null {
  const spot = camera.project(at);
  if (spot === null) return null;
  const units = camera.unitsPerPixel(spot.depth);
  const ahead = camera.project(add(at, scale(way, units)));
  const seen = ahead === null ? 0 : gapBetween(spot, ahead);
  if (seen < LEAST_SEEN) return null;
  const pixel = units * Math.min(MOST_STRETCH, 1 / seen);
  return { tail: add(at, scale(way, from * pixel)), tip: add(at, scale(way, to * pixel)) };
}
