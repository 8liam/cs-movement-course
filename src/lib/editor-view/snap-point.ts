import type { Point } from '../geometry/geometry.types';
import { add, dot, length, scale, subtract } from '../geometry/vector';
import type { Thing, ThingKey } from '../editor/editor.types';
import { pointOn } from '../editor/pick';
import type { Ray } from '../editor/pick';
import { distanceToLine, reachAlong } from './aim';
import type { Spot } from './camera';
import { gapBetween } from './handle-shapes';
import { LOOK_AROUND, MEASURE_SIZES } from './measure-tool.config';
import { outlineOf } from './outline';
import type { Pointer, ToolContext } from './tool.types';
import { FLAT_START } from './view.config';

/** A point to measure from, and what it is on. */
export interface SnapPoint {
  readonly at: Point;
  /** square: the place on an edge that is straight across from the first point. */
  readonly on: 'corner' | 'edge' | 'square' | 'surface';
}

/** Things under the pointer and right beside it, the front ones only. */
function near(context: ToolContext, { x, y }: Spot): readonly Thing[] {
  const found = new Map<ThingKey, Thing>();
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const) {
    const [hit] = context.hitsAt({ x: x + dx * LOOK_AROUND, y: y + dy * LOOK_AROUND });
    if (hit !== undefined) found.set(hit.key, hit.thing);
  }
  return [...found.values()];
}

/** The place on an edge that a line of sight goes by closest. */
function onEdge(ray: Ray, from: Point, to: Point): Point {
  const way = subtract(to, from);
  const size = length(way);
  const along = scale(way, 1 / size);
  const reach = reachAlong(ray, from, along) ?? 0;
  return add(from, scale(along, Math.max(0, Math.min(size, reach))));
}

/** Where on an edge it is straight across from a point, or null when that is past its ends. */
function acrossFrom(point: Point, from: Point, to: Point): Point | null {
  const way = subtract(to, from);
  const share = dot(subtract(point, from), way) / dot(way, way);
  return share < 0 || share > 1 ? null : add(from, scale(way, share));
}

/**
 * The exact point somebody means: a corner first, then an edge, then the surface itself. From `first` on, an
 * edge is also caught where it is straight across, because that is how wide a gap is.
 */
export function snapPoint(context: ToolContext, pointer: Pointer, first: Point | null): SnapPoint | null {
  const { camera, hitsAt } = context;
  const [hit] = hitsAt(pointer);
  const ray = camera.isFlat ? { ...pointer.ray, from: pointOn(pointer.ray, -FLAT_START) } : pointer.ray;
  const surface: SnapPoint | null = hit === undefined ? null : { at: pointOn(ray, hit.distance), on: 'surface' };
  if (pointer.isFree) return surface;
  let best: { readonly point: SnapPoint; readonly gap: number; readonly depth: number } | null = null;
  const offer = (point: SnapPoint, reach: number): void => {
    const spot = camera.project(point.at);
    if (spot === null) return;
    const gap = gapBetween(spot, pointer);
    if (gap > reach || (best !== null && (gap > best.gap + 0.5 || (gap > best.gap - 0.5 && spot.depth >= best.depth)))) return;
    best = { point, gap, depth: spot.depth };
  };
  const chosen = (): SnapPoint | null => best?.point ?? null;
  const edges = near(context, pointer).flatMap(outlineOf);
  for (const at of edges.flat()) offer({ at, on: 'corner' }, MEASURE_SIZES.corner);
  if (best !== null) return chosen();
  const close = edges.filter(([from, to]) => {
    const [a, b] = [camera.project(from), camera.project(to)];
    return a !== null && b !== null && distanceToLine(pointer, a, b) <= MEASURE_SIZES.edge;
  });
  for (const [from, to] of close) {
    const at = first === null ? null : acrossFrom(first, from, to);
    if (at !== null) offer({ at, on: 'square' }, MEASURE_SIZES.corner);
  }
  if (best !== null) return chosen();
  for (const [from, to] of close) offer({ at: onEdge(ray, from, to), on: 'edge' }, MEASURE_SIZES.edge * 2);
  return chosen() ?? surface;
}
