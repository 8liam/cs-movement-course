import { cos, sin } from '@unsurf/cs-movement';
import { DEGREES_PER_TURN, HALF_TURN, TURN_COS, TURN_SIN } from './geometry.config';
import type { Point, QuarterTurns } from './geometry.types';

/** Quarter turns about Y, to the left. */
export function turnPoint(point: Point, turns: QuarterTurns): Point {
  const cosine = TURN_COS[turns];
  const sine = TURN_SIN[turns];
  // The + 0 turns a negative zero into a plain one.
  return [point[0] * cosine + point[2] * sine + 0, point[1], point[2] * cosine - point[0] * sine + 0];
}

/** Any turn about Y, to the left, in degrees. Quarter turns stay exact. */
export function turnerOf(yaw: number): (point: Point) => Point {
  const turns = (((yaw / DEGREES_PER_TURN) % 4) + 4) % 4;
  if (turns === 0 || turns === 1 || turns === 2 || turns === 3) return (point) => turnPoint(point, turns);
  const [cosine, sine] = [cos((yaw * Math.PI) / HALF_TURN), sin((yaw * Math.PI) / HALF_TURN)];
  return ([x, y, z]) => [x * cosine + z * sine, y, z * cosine - x * sine];
}
