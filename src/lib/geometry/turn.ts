import { TURN_COS, TURN_SIN } from './geometry.config';
import type { Point, QuarterTurns } from './geometry.types';

/** Quarter turns about Y, to the left. */
export function turnPoint(point: Point, turns: QuarterTurns): Point {
  const cos = TURN_COS[turns];
  const sin = TURN_SIN[turns];
  // The + 0 turns a negative zero into a plain one.
  return [point[0] * cos + point[2] * sin + 0, point[1], point[2] * cos - point[0] * sin + 0];
}
