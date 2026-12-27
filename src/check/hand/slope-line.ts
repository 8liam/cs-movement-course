import { FULL_TURN } from '../../lib/geometry/geometry.config';
import { SPIRAL_ROOM } from './pro-bot.config';
import type { Slope } from './pro-bot.types';
import { turnBetween, yawOf } from './steering';
import type { Spot } from './steering';

interface Piece {
  readonly x: number;
  readonly z: number;
  /** Height where it begins, and how far it sinks per unit. */
  readonly top: number;
  readonly fall: number;
  /** One unit along it. */
  readonly alongX: number;
  readonly alongZ: number;
  readonly length: number;
  /** Way along the ridge to where it begins. */
  readonly before: number;
}

/** Where someone is on a slope. */
export interface OnSlope {
  /** Way along the ridge, from 0 to 1. Beyond that before and after it. */
  readonly at: number;
  /** Distance from the ridge, on the side that is ridden. */
  readonly width: number;
  /** Height of the ridge there. -Infinity when the whole slope is far above or below. */
  readonly ridge: number;
}

/** A slope with what the hand measures on it. */
export interface RiddenSlope extends Slope {
  readonly line: SlopeLine;
}

export function rideable(slopes: readonly Slope[]): RiddenSlope[] {
  return slopes.map((slope) => ({ ...slope, line: new SlopeLine(slope) }));
}

/** Measures along and across a slope that is straight or bends evenly. */
export class SlopeLine {
  readonly length: number;
  /** Degrees it turns left over its whole length. */
  readonly turn: number;
  /** 1 when the ridden side is on the right of the ridge, -1 on the left. */
  private readonly side: 1 | -1;
  private readonly pieces: readonly Piece[];
  private readonly startYaw: number;

  constructor({ ridge, face }: Slope) {
    this.side = face === 'right' ? 1 : -1;
    const pieces: Piece[] = [];
    let before = 0;
    for (const [index, [x, top, z]] of ridge.entries()) {
      const next = ridge[index + 1];
      if (next === undefined) break;
      const length = Math.hypot(next[0] - x, next[2] - z);
      pieces.push({ x, z, top, fall: (top - next[1]) / length, alongX: (next[0] - x) / length, alongZ: (next[2] - z) / length, length, before });
      before += length;
    }
    this.pieces = pieces;
    this.length = before;
    const yaws = pieces.map(({ alongX, alongZ }) => yawOf(alongX, alongZ));
    const between = yaws.slice(1).reduce((sum, yaw, index) => sum + turnBetween(yaws[index] ?? yaw, yaw), 0);
    const step = yaws.length > 1 ? between / (yaws.length - 1) : 0;
    this.turn = step * yaws.length;
    this.startYaw = (yaws[0] ?? 0) - step / 2;
  }

  /** `y` tells the turns of a spiral apart. */
  locate(x: number, y: number, z: number): OnSlope {
    const { pieces, side, length } = this;
    let nearest = Infinity;
    let at = 0;
    let width = 0;
    let height = -Infinity;
    // A search calls this on every tick, so it makes no objects on the way.
    let index = -1;
    for (const piece of pieces) {
      index++;
      const awayX = x - piece.x;
      const awayZ = z - piece.z;
      const along = awayX * piece.alongX + awayZ * piece.alongZ;
      const from = index === 0 ? -Infinity : 0;
      const to = index === pieces.length - 1 ? Infinity : piece.length;
      const held = Math.max(from, Math.min(to, along));
      const ridge = piece.top - piece.fall * Math.max(0, Math.min(piece.length, along));
      if (Math.abs(y - ridge) > SPIRAL_ROOM) continue;
      const offX = awayX - held * piece.alongX;
      const offZ = awayZ - held * piece.alongZ;
      const distance = offX * offX + offZ * offZ;
      if (distance >= nearest) continue;
      nearest = distance;
      at = (piece.before + held) / length;
      width = side * (awayZ * piece.alongX - awayX * piece.alongZ);
      height = ridge;
    }
    return { at, width, ridge: height };
  }

  /** The way the ridge runs, in degrees. */
  yawAt(at: number): number {
    return this.startYaw + this.turn * Math.max(0, Math.min(1, at));
  }

  /** A spot this far along it and this far from the ridge. */
  spot(at: number, width: number): Spot {
    const way = at * this.length;
    const piece = this.pieces.findLast(({ before }) => before <= way) ?? this.pieces[0];
    if (piece === undefined) return [0, 0];
    const { x, z, alongX, alongZ, before } = piece;
    const out = width * this.side;
    return [x + alongX * (way - before) - alongZ * out, z + alongZ * (way - before) + alongX * out];
  }

  /** One over the radius of its bend, in units. Positive when it bends around the side that is not ridden. */
  get bend(): number {
    return ((this.turn / FULL_TURN) * 2 * Math.PI * this.side) / this.length;
  }
}
