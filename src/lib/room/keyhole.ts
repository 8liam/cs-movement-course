import { HULL_HALF_WIDTH, HULL_STAND_HEIGHT } from '@unsurf/cs-movement';
import type { Point } from '../geometry/geometry.types';
import { KEYHOLE } from './keyhole.config';
import type { KeyholeReach, WallPiece } from './keyhole.types';
import { from, layRamp } from './ramp';
import type { Cursor, RampShape } from './ramp.types';

/** The wall across a ramp, with a hole just over its face, so that nobody flies past a ramp without going through there. */
export function layKeyhole(start: Cursor, plan: RampShape, reach: KeyholeReach = KEYHOLE.reach): WallPiece[] {
  const { at, spare, beside, behind, under, depth } = KEYHOLE;
  const { width, steepness, face, turn = 0, length, fall, fallAtEnd = fall, tunnel = depth } = plan;
  const fallThere = fall + (fallAtEnd - fall) * at;
  const { end } = layRamp(start, { ...plan, length: length * at, turn: turn * at, fallAtEnd: fallThere });
  const out = face === 'right' ? 1 : -1;
  const [before, after] = face === 'right' ? [reach.left, reach.right] : [reach.right, reach.left];
  const low = -width * steepness;
  // A hull is a box, so on a face it needs its height and what the face falls across it.
  const above = HULL_STAND_HEIGHT + 2 * HULL_HALF_WIDTH * steepness + spare;
  const right = width + beside;
  /** Corners of one piece, seen from the ramp: across, and up. */
  const piece = (corners: readonly (readonly [across: number, up: number])[]): WallPiece =>
    [0, tunnel].flatMap((ahead) => corners.map(([across, up]): Point => from(end, ahead, out * across, up - ahead * fallThere)));
  const block = (near: number, far: number, bottom: number, top: number): WallPiece =>
    piece([[near, bottom], [far, bottom], [near, top], [far, top]]);
  return [
    block(-before, -behind, low - reach.down, reach.up),
    block(right, width + after, low - reach.down, reach.up),
    // Its lower edge follows the face, or there would be room to fly through without touching the ramp.
    piece([[0, above], [right, above - right * steepness], [0, reach.up], [right, reach.up]]),
    block(-behind, 0, above, reach.up),
    block(-behind, right, low - reach.down, low - under),
  ];
}
