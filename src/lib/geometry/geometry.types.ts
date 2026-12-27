import type { Brush } from '@unsurf/cs-movement';

/** x, y, z in Source units. Y is up. */
export type Point = readonly [x: number, y: number, z: number];

export interface Box {
  readonly min: Point;
  readonly max: Point;
}

/** One flat side of a convex solid. Points run counter-clockwise seen from outside. */
export interface Face {
  readonly normal: Point;
  readonly points: readonly Point[];
}

/** The same solid twice: planes for the physics, polygons for the renderer. */
export interface Convex {
  readonly brush: Brush;
  readonly faces: readonly Face[];
}

export type QuarterTurns = 0 | 1 | 2 | 3;
