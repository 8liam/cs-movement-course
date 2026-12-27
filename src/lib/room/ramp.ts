import { cos, sin } from '@unsurf/cs-movement';
import { FULL_TURN, HALF_TURN } from '../geometry/geometry.config';
import type { Point } from '../geometry/geometry.types';
import { length as lengthOf, subtract } from '../geometry/vector';
import { BACK_WIDTH, PIECE_FALL, PIECE_TURN } from './ramp.config';
import type { Cursor, Ramp, RampPiece, RampShape } from './ramp.types';

/** A spot measured from the cursor: ahead, to the right, and up. */
export function from({ at: [x, y, z], yaw }: Cursor, ahead: number, right: number, up: number): Point {
  const angle = (yaw * Math.PI) / HALF_TURN;
  const sine = sin(angle);
  const cosine = cos(angle);
  return [x - sine * ahead + cosine * right, y + up, z - cosine * ahead - sine * right];
}

/** How many straight pieces a ramp is cut into. */
export function countPieces({ turn = 0, fall, fallAtEnd = fall }: RampShape): number {
  return Math.max(1, Math.round(Math.abs(turn) / PIECE_TURN), Math.round(Math.abs(fallAtEnd - fall) / PIECE_FALL));
}

/** Lays a ramp down and says where its ridge ends. */
export function layRamp(start: Cursor, plan: RampShape): { ramp: Ramp; end: Cursor } {
  const { face, length, fall, fallAtEnd = fall, turn = 0, width, steepness, back: behind = BACK_WIDTH } = plan;
  const pieces = countPieces(plan);
  const out = face === 'right' ? 1 : -1;
  const height = width * steepness;
  const ridge: Point[] = [];
  const foot: Point[] = [];
  const back: Point[] = [];
  // Corners sit on the bend itself, and each cut is square to it.
  const radius = turn === 0 ? 0 : length / ((turn / FULL_TURN) * 2 * Math.PI);
  let end = start;
  for (let cut = 0; cut <= pieces; cut++) {
    const part = cut / pieces;
    const turned = (turn * part * Math.PI) / HALF_TURN;
    const ahead = turn === 0 ? length * part : radius * sin(turned);
    const right = turn === 0 ? 0 : -radius * (1 - cos(turned));
    const sunk = fall + ((fallAtEnd - fall) * part) / 2;
    end = { at: from(start, ahead, right, -length * sunk * part), yaw: start.yaw + turn * part };
    ridge.push(end.at);
    foot.push(from(end, 0, out * width, -height));
    back.push(from(end, 0, -out * behind, -height));
  }
  return { ramp: { ridge, foot, back, face, width, steepness }, end };
}

/** A ramp as convex pieces. */
export function rampPieces({ ridge, foot, back }: Ramp): RampPiece[] {
  let laid = 0;
  return ridge.slice(1).map((to, index) => {
    const start = ridge[index] ?? to;
    const ruling = { from: start, to, laid };
    laid += lengthOf(subtract(to, start));
    return { points: [ridge, foot, back].flatMap((edge) => edge.slice(index, index + 2)), ruling };
  });
}
