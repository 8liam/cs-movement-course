import type { Point } from '../geometry/geometry.types';
import { add, scale } from '../geometry/vector';
import { boundsOfAll, middleOf } from '../editor/bounds';
import type { Axis } from '../editor/editor.types';
import type { EditorCamera, Projected, Spot } from './camera';
import type { ToolContext } from './tool.types';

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
