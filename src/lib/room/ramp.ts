import { cos, sin } from '@unsurf/cs-movement';
import { FULL_TURN, HALF_TURN } from '../geometry/geometry.config';
import type { Point } from '../geometry/geometry.types';
import { turnOf } from '../geometry/turn';
import { length as lengthOf, subtract } from '../geometry/vector';
import { BACK_WIDTH, LEAST_PIECE, LEAST_TURN, PIECE_FALL, PIECE_TURN, PROPOSAL_STEPS } from './ramp.config';
import type { Cursor, Ramp, RampPiece, RampShape } from './ramp.types';

/** A spot measured from the cursor: ahead, to the right, and up. */
export function from({ at: [x, y, z], yaw }: Cursor, ahead: number, right: number, up: number): Point {
  const [cosine, sine] = turnOf(yaw);
  return [x - sine * ahead + cosine * right, y + up, z - cosine * ahead - sine * right];
}

/** The degrees a ramp bends. None, when they are too few to tell it from a straight one. */
export function rampTurn({ turn = 0 }: Pick<RampShape, 'turn'>): number {
  return Math.abs(turn) < LEAST_TURN ? 0 : turn;
}

/** How many straight pieces a ramp is cut into. */
export function countPieces({ turn = 0, fall, fallAtEnd = fall }: Omit<RampShape, 'length'>): number {
  return Math.max(1, Math.round(Math.abs(turn) / PIECE_TURN), Math.round(Math.abs(fallAtEnd - fall) / PIECE_FALL));
}

/** Toward the middle of its bend, this is how far the solid reaches from the ridge. 0 for a straight ramp. */
export function insideReach(plan: Pick<RampShape, 'turn' | 'face' | 'width' | 'back'>): number {
  const turn = rampTurn(plan);
  if (turn === 0) return 0;
  const isFaceInside = (plan.face === 'left') === turn > 0;
  return isFaceInside ? plan.width : (plan.back ?? BACK_WIDTH);
}

/** As long as the edge on the inside of the bend is shorter than the ridge, and a little for each piece. */
function shortestLength(plan: Omit<RampShape, 'length'>): number {
  const bend = (Math.abs(rampTurn(plan)) * Math.PI) / HALF_TURN;
  return insideReach(plan) * bend + countPieces(plan) * LEAST_PIECE;
}

/** Does it bend around a spot inside its own solid, so that its pieces turn inside out? Or have they no length? */
export function isRampTooShort(plan: RampShape): boolean {
  return plan.length < shortestLength(plan);
}

/** The least `length` for a ramp with this turn, width and back, rounded up to 0.01. */
export function leastRampLength(plan: Omit<RampShape, 'length'>): number {
  return Math.ceil(shortestLength(plan) * PROPOSAL_STEPS) / PROPOSAL_STEPS;
}

/** The most degrees this ramp may bend at its length, to either side. 0 when it is too short for any bend. */
export function mostRampTurn(plan: RampShape): number {
  const room = plan.length - countPieces(plan) * LEAST_PIECE;
  const reach = insideReach(plan);
  if (room <= 0 || reach === 0) return 0;
  return Math.floor(((room / reach) * HALF_TURN * PROPOSAL_STEPS) / Math.PI) / PROPOSAL_STEPS;
}

/** Lays a ramp down and says where its ridge ends. */
export function layRamp(start: Cursor, plan: RampShape): { ramp: Ramp; end: Cursor } {
  const { face, length, fall, fallAtEnd = fall, width, steepness, back: behind = BACK_WIDTH } = plan;
  const turn = rampTurn(plan);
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
