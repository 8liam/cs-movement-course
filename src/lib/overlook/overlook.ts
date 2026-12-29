import type { Brush } from '@unsurf/cs-movement';
import type { Point } from '../geometry/geometry.types';
import { dot } from '../geometry/vector';
import type { BuiltRoom } from '../map/map.types';

const RADIANS = Math.PI / 180;

/** Where the camera looks: along this way, to the right of the picture, and to its top. */
export interface Aim {
  readonly ahead: Point;
  readonly right: Point;
  readonly up: Point;
}

/** How far a picture reaches from its middle, as height or width for each unit of depth. */
export interface Lens {
  readonly across: number;
  readonly high: number;
}

/** By yaw and pitch in degrees, as a player has them. */
export function aimOf(yaw: number, pitch: number): Aim {
  const [sinYaw, cosYaw] = [Math.sin(yaw * RADIANS), Math.cos(yaw * RADIANS)];
  const [sinPitch, cosPitch] = [Math.sin(pitch * RADIANS), Math.cos(pitch * RADIANS)];
  return {
    ahead: [-sinYaw * cosPitch, sinPitch, -cosYaw * cosPitch],
    right: [cosYaw, 0, -sinYaw],
    up: [sinYaw * sinPitch, cosPitch, cosYaw * sinPitch],
  };
}

/** The lens of the stage: `fov` is from left to right on a picture of 4:3, and the height of the picture follows from that. */
export function lensOf(fov: number, aspect: number): Lens {
  const high = Math.tan((fov * RADIANS) / 2) * (3 / 4);
  return { across: high * aspect, high };
}

/** Shares of the picture that stay free at its edges. */
export interface Margins {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** The closest place from which all points are in the picture, looking that way. Null without a point. */
export function placeToSee(points: Iterable<Point>, { ahead, right, up }: Aim, lens: Lens, margins: Margins): Point | null {
  const edges = {
    right: lens.across * (1 - 2 * margins.right),
    left: lens.across * (1 - 2 * margins.left),
    top: lens.high * (1 - 2 * margins.top),
    bottom: lens.high * (1 - 2 * margins.bottom),
  };
  // How far out each edge of the picture has to be, where the depth is zero.
  let [toRight, toLeft, toTop, toBottom] = [-Infinity, -Infinity, -Infinity, -Infinity];
  for (const point of points) {
    const depth = dot(point, ahead);
    const [x, y] = [dot(point, right), dot(point, up)];
    toRight = Math.max(toRight, x - edges.right * depth);
    toLeft = Math.max(toLeft, -x - edges.left * depth);
    toTop = Math.max(toTop, y - edges.top * depth);
    toBottom = Math.max(toBottom, -y - edges.bottom * depth);
  }
  if (toRight === -Infinity) return null;
  const depth = Math.min(-(toRight + toLeft) / (edges.right + edges.left), -(toTop + toBottom) / (edges.top + edges.bottom));
  // In the middle of what is left free.
  const x = (toRight - toLeft + (edges.right - edges.left) * depth) / 2;
  const y = (toTop - toBottom + (edges.top - edges.bottom) * depth) / 2;
  return [
    ahead[0] * depth + right[0] * x + up[0] * y,
    ahead[1] * depth + right[1] * x + up[1] * y,
    ahead[2] * depth + right[2] * x + up[2] * y,
  ];
}

export function cornersOf({ min, max }: Pick<Brush, 'min' | 'max'>): readonly Point[] {
  return [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z): Point => [x, y, z])));
}

/** The boxes around all there is, as far as they stick out of the mist. Platforms are where their way begins. */
export function boxesOf({ solids, ladders, water, platforms, definition: { mist } }: BuiltRoom): readonly Pick<Brush, 'min' | 'max'>[] {
  return [...solids, ...ladders, ...water, ...platforms].map(({ brush: { min, max } }) => ({ min: { ...min, y: Math.min(max.y, Math.max(min.y, mist.top)) }, max }));
}
