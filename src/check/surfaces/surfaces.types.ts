import type { Point } from '../../lib/geometry/geometry.types';
import type { BuiltPlatform } from '../../lib/room/room.types';
import type { Slope } from '../hand/pro-bot.types';
import type { RiddenSlope } from '../hand/slope-line';

/** x and z. */
export type Flat = readonly [x: number, z: number];

interface Named {
  /** Index among the surfaces of the room. */
  readonly id: number;
  /** Made from the kind and the spot. Only for people who read a report. */
  readonly name: string;
  /** About the middle. */
  readonly middle: Point;
}

/** One flat side to stand on, seen from above. */
export interface Tile {
  readonly corners: readonly Flat[];
  readonly normal: Point;
  /** Of the plane: dot(normal, point). */
  readonly distance: number;
}

/** Tops that lie in one plane and touch each other. */
export interface Floor extends Named {
  readonly kind: 'floor';
  readonly tiles: readonly Tile[];
  /** Feet positions where a player fits, with some that hang over the edge. */
  readonly spots: readonly Point[];
}

/** A row of faces too steep to stand on, below one ridge. It can be ridden both ways. A long one is cut into several surfaces: being further along is being somewhere else. */
export interface Face extends Named {
  readonly kind: 'slope';
  /** Index of the slope for each direction, among all slopes of the room. */
  readonly ways: readonly [number, number];
  readonly width: number;
  /** The part of the slope that this is, along the first way. */
  readonly within: readonly [from: number, to: number];
  /** Parts along the first way and distances from the ridge where a player fits. */
  readonly spots: readonly { readonly at: number; readonly width: number }[];
}

export interface Ladder extends Named {
  readonly kind: 'ladder';
  readonly min: Point;
  readonly max: Point;
  /** Feet positions in front of each side that can be reached. */
  readonly spots: readonly Point[];
}

export interface Pool extends Named {
  readonly kind: 'water';
  readonly min: Point;
  readonly max: Point;
}

/** A zone to touch: the way into the next stage, or the finish. */
export interface Goal extends Named {
  readonly kind: 'goal';
  readonly min: Point;
  readonly max: Point;
  /** The stage that a player has to be in: the zone leads from it to the next one, or ends the run. */
  readonly stage: number;
}

/** A box that speeds up whoever touches it. */
export interface Boost extends Named {
  readonly kind: 'booster';
  readonly min: Point;
  readonly max: Point;
  /** One unit long. */
  readonly push: Point;
  readonly speed: number;
}

/** The top of a platform. Where that is depends on the time. */
export interface Lift extends Named {
  readonly kind: 'platform';
  /** Where its way begins, like all numbers here. */
  readonly tiles: readonly Tile[];
  readonly spots: readonly Point[];
  readonly way: BuiltPlatform;
  /** How many there really are in a second. */
  readonly tickRate: number;
}

export type Surface = Floor | Face | Ladder | Pool | Goal | Boost | Lift;

export interface Surfaces {
  readonly all: readonly Surface[];
  /** What the `slide` moves count. */
  readonly slopes: readonly RiddenSlope[];
  readonly widths: readonly number[];
}

export interface SlopeWithWidth extends Slope {
  readonly width: number;
}
