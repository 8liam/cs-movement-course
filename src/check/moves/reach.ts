import { GRAVITY, HULL_STAND_HEIGHT, WATER_LEVEL } from '@unsurf/cs-movement';
import type { Point } from '../../lib/geometry/geometry.types';
import { clamp } from '../../utils/clamp';
import { feetOf, speedOf } from '../search/simulator';
import type { Moment } from '../search/simulator';
import { spotsAlong } from '../surfaces/lifts';
import { feetOnSlope } from '../surfaces/surfaces';
import type { Surface, Surfaces } from '../surfaces/surfaces.types';
import { JUMP_SPEED, REACH, RUNNER, TUCK_GAIN } from './moves.config';

/** Level distance, and how much higher it is. */
type Way = readonly [way: number, rise: number];

export const flatDistance = ([ax, , az]: Point, [bx, , bz]: Point): number => Math.hypot(ax - bx, az - bz);

/** How high the feet get with this speed upward and the legs up. */
const topOf = (upward: number): number => upward ** 2 / (2 * GRAVITY) + TUCK_GAIN;

/** Seconds until a player who leaves with this upward speed is back at a height above the takeoff. */
export function airTime(rise: number, upward: number): number {
  return upward / GRAVITY + Math.sqrt((2 * Math.max(1, topOf(upward) - rise)) / GRAVITY);
}

/** Guesses what can be reached from where. It costs little, and it may be wrong a little: the simulator has the last word. */
export class Reach {
  private readonly surfaces: Surfaces;
  private readonly ways = new Map<string, readonly Way[]>();
  private readonly outlines = new Map<Surface, readonly Point[]>();

  constructor(surfaces: Surfaces) {
    this.surfaces = surfaces;
  }

  /** From 0 for out of reach to 1 for near. */
  hopeOf(moment: Moment, from: Surface | null, to: Surface): number {
    const { body } = moment;
    const isSwimming = body.waterLevel >= WATER_LEVEL.Waist && from?.kind === 'water';
    const upward = body.onGround || isSwimming ? JUMP_SPEED : body.velocity.y;
    const highest = topOf(Math.max(0, upward));
    const speed = Math.max(RUNNER, speedOf(moment));
    // Whoever stands or swims can go to the best place for it first.
    const ways = from !== null && (isSwimming || (body.onGround && (from.kind === 'floor' || from.kind === 'platform'))) ? this.waysBetween(from, to) : this.waysFrom(feetOf(moment), to);
    let most = 0;
    for (const [way, rise] of ways) {
      if (rise > highest) continue;
      const seconds = airTime(rise, upward);
      const part = Math.max(0, way - REACH.spare) / ((speed + REACH.gain * seconds) * seconds);
      // Long falls miss more than short ones, and what is further down is mostly reached over something in between.
      const late = Math.min(1, REACH.fall / seconds) ** 2;
      most = Math.max(most, late * clamp((REACH.never - part) / (REACH.never - REACH.sure), 0, 1));
    }
    return most;
  }

  /** How far off a failed move was, seen from where the player fell below the surface. */
  missOf(to: Surface, feet: Point): number {
    let least = Infinity;
    for (const spot of this.spotsOf(to)) least = Math.min(least, flatDistance(spot, feet) + Math.abs(spot[1] - feet[1]) / 4);
    return least;
  }

  /** How far each place on a surface is, and how far up. */
  private *waysFrom(feet: Point, to: Surface): Generator<Way, void> {
    const under = undersideOf(to);
    for (const spot of this.spotsOf(to)) yield [flatDistance(spot, feet), spot[1] - under - feet[1]];
  }

  private waysBetween(from: Surface, to: Surface): readonly Way[] {
    const key = `${from.id}>${to.id}`;
    const known = this.ways.get(key);
    if (known !== undefined) return known;
    const under = undersideOf(to);
    const ways = this.spotsOf(to).map((spot): Way => {
      const near = this.spotsOf(from).reduce((best, other) => (flatDistance(other, spot) < flatDistance(best, spot) ? other : best), from.middle);
      return [flatDistance(near, spot), spot[1] - under - near[1]];
    });
    this.ways.set(key, ways);
    return ways;
  }

  /** Some places on a surface, enough to tell how far it is. */
  private spotsOf(surface: Surface): readonly Point[] {
    const known = this.outlines.get(surface);
    if (known !== undefined) return known;
    const all = outlineOf(surface, this.surfaces);
    const step = Math.max(1, all.length / REACH.spots);
    const spots = Array.from({ length: Math.ceil(all.length / step) }, (_, index) => all[Math.floor(index * step)] ?? surface.middle);
    this.outlines.set(surface, spots);
    return spots;
  }
}

function outlineOf(surface: Surface, { slopes }: Surfaces): Point[] {
  if (surface.kind === 'floor' || surface.kind === 'ladder') return surface.spots.length === 0 ? [surface.middle] : [...surface.spots];
  if (surface.kind === 'platform') return [...spotsAlong(surface)];
  if (surface.kind === 'slope') {
    const slope = slopes[surface.ways[0]];
    return slope === undefined ? [] : surface.spots.map(({ at, width }) => feetOnSlope(slope, at, width));
  }
  const { min, max } = surface;
  return REACH.parts.flatMap((x) => REACH.parts.map((z): Point => [min[0] + (max[0] - min[0]) * x, surface.kind === 'water' ? max[1] : min[1], min[2] + (max[2] - min[2]) * z]));
}

/** Hands reach a ladder from under it, a zone is touched by any part of the hull, and water can be fallen into from the side. */
function undersideOf(surface: Surface): number {
  if (surface.kind === 'water') return surface.max[1] - surface.min[1];
  return surface.kind === 'ladder' || surface.kind === 'goal' || surface.kind === 'booster' ? HULL_STAND_HEIGHT : 0;
}
