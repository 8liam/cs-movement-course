import { HULL_HALF_WIDTH, HULL_STAND_HEIGHT, WATER_LEVEL } from '@unsurf/cs-movement';
import type { Flight } from '../hand/pro-bot.types';
import { DEGREES_TO_RADIANS } from '../hand/steering';
import { feetOf } from './simulator';
import type { Moment, Simulator } from './simulator';
import { feetOn, isOver } from '../surfaces/flat';
import type { Surface, Surfaces } from '../surfaces/surfaces.types';
import { ON } from './where.config';

/** Being on a surface, or in the air right after leaving it. */
export interface Place {
  readonly key: string;
  /** The same for every part of one slope. Ending on another part than planned is no failure. */
  readonly group: string;
  readonly surface: Surface | null;
  readonly isAir: boolean;
}

function awayFrom(value: number, min: number, max: number): number {
  return Math.max(0, min - value, value - max);
}

/** The surface that a player is on, or null in the air. */
export function surfaceUnder({ all, slopes }: Surfaces, moment: Pick<Moment, 'body'>): Surface | null {
  const { onGround, onLadder, surfing, waterLevel } = moment.body;
  const [x, y, z] = feetOf(moment);
  const nearest = (awayOf: (surface: Surface) => number, most: number): Surface | null => {
    let [found, least]: [Surface | null, number] = [null, most];
    for (const surface of all) {
      const away = awayOf(surface);
      if (away < least) [found, least] = [surface, away];
    }
    return found;
  };
  if (onLadder) {
    return nearest((surface) => (surface.kind === 'ladder' ? awayFrom(x, surface.min[0], surface.max[0]) + awayFrom(z, surface.min[2], surface.max[2]) + awayFrom(y, surface.min[1], surface.max[1]) : Infinity), ON.ladder);
  }
  if (waterLevel >= WATER_LEVEL.Waist) {
    return nearest((surface) => (surface.kind === 'water' ? awayFrom(x, surface.min[0], surface.max[0]) + awayFrom(z, surface.min[2], surface.max[2]) + awayFrom(y, surface.min[1], surface.max[1]) : Infinity), ON.water);
  }
  if (onGround) {
    return nearest((surface) => {
      if (surface.kind !== 'floor') return Infinity;
      const tile = surface.tiles.find(({ corners }) => isOver(corners, x, z, HULL_HALF_WIDTH));
      return tile === undefined ? Infinity : Math.abs(feetOn(tile, x, z, HULL_HALF_WIDTH) - y);
    }, ON.floor);
  }
  if (!surfing) return null;
  return nearest((surface) => {
    if (surface.kind !== 'slope') return Infinity;
    const slope = slopes[surface.ways[0]];
    if (slope === undefined) return Infinity;
    const { at, width, ridge } = slope.line.locate(x, y, z);
    const [from, to] = surface.within;
    if (at < (from === 0 ? -ON.beside / slope.line.length : from) || at > (to === 1 ? 1 + ON.beside / slope.line.length : to)) return Infinity;
    if (width < -ON.beside || width > surface.width + ON.beside) return Infinity;
    return Math.abs(ridge - width * slope.steepness + slope.steepness * HULL_HALF_WIDTH - y);
  }, ON.slope);
}

export const placeKey = (surface: Surface | null, isAir: boolean): string => `${isAir ? 'off' : 'on'} ${surface?.id ?? ''}`;

/** On ground, a ladder, a ramp or in water, or in the air after one of those. `isLanding` is for the end of a flight: it may end on the slope it left. */
export function placeOf(surfaces: Surfaces, moment: Moment, left: Surface | null, isLanding = false): Place {
  const surface = surfaceUnder(surfaces, moment);
  const isSame = surface?.kind === 'slope' && left?.kind === 'slope' && surface.ways[0] === left.ways[0];
  const isAir = surface === null || (isSame && !isLanding) || (surface.kind === 'ladder' && surface === left);
  const at = surface ?? left;
  const way = isAir ? 'off' : 'on';
  return { key: placeKey(at, isAir), group: `${way} ${at?.kind === 'slope' ? `slope ${at.ways[0]}` : (at?.id ?? '')}`, surface: at, isAir };
}

/** At the end of a stage: through its gate, standing in the next one, or at the finish. */
export function hasReached({ room }: Simulator, { run, body }: Moment, stage: number): boolean {
  return run.phase === 'finished' || (run.stage > stage && (body.onGround || room.stages[stage]?.isWarp === true));
}

/** Touches down with the view at rest. A sweep that began there would spoil whatever comes next. */
export function settleAt({ body: { origin, yaw } }: Moment): Flight {
  const turned = yaw * DEGREES_TO_RADIANS;
  return { kind: 'flight', land: [origin.x - Math.sin(turned) * ON.ahead, origin.z - Math.cos(turned) * ON.ahead], strafes: [{ seconds: ON.settles, past: 0 }], into: 'ground' };
}

/** Feet height at which a falling player has missed a surface. */
export function lowestFor({ slopes }: Surfaces, moment: Moment, to: Surface | null): number {
  if (to === null) return -Infinity;
  if (to.kind === 'floor') return to.middle[1] - (to.middle[1] < feetOf(moment)[1] ? ON.under : 1);
  if (to.kind === 'slope') {
    const slope = slopes[to.ways[0]];
    return slope === undefined ? -Infinity : Math.min(...slope.ridge.map(([, y]) => y)) - to.width * slope.steepness - HULL_HALF_WIDTH;
  }
  return to.min[1] - HULL_STAND_HEIGHT;
}
