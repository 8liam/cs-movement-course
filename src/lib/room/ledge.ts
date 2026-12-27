import type { RoomBuilder, Surface } from './room.types';

/** A block to stand on. */
export interface Ledge {
  readonly x: readonly [from: number, to: number];
  /** Far end first: rooms run along -Z. */
  readonly z: readonly [from: number, to: number];
  readonly top: number;
  readonly bottom: number;
  readonly surface: Surface;
}

export function buildLedge(builder: RoomBuilder, { x, z, top, bottom, surface }: Ledge): void {
  builder.box([x[0], bottom, z[0]], [x[1], top, z[1]], surface);
}
