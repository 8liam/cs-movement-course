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

/** Cosine and sine of a turn in degrees. Exact for quarter turns. */
export function turnOf(yaw: number): readonly [cosine: number, sine: number] {
  const turns = (((yaw / DEGREES_PER_TURN) % 4) + 4) % 4;
  if (turns === 0 || turns === 1 || turns === 2 || turns === 3) return [TURN_COS[turns], TURN_SIN[turns]];
  const angle = (yaw * Math.PI) / HALF_TURN;
  return [cos(angle), sin(angle)];
}

/** Any turn about Y, to the left, in degrees. Quarter turns stay exact. */
export function turnerOf(yaw: number): (point: Point) => Point {
  const [cosine, sine] = turnOf(yaw);
  // The + 0 turns a negative zero into a plain one.
  return ([x, y, z]) => [x * cosine + z * sine + 0, y, z * cosine - x * sine + 0];
}
