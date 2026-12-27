import type { ProMove } from '../hand/pro-bot.types';
import { slip, slipState } from '../moves/slip';
import type { Surface } from '../surfaces/surfaces.types';
import { EXPLORE, STAND } from './explore.config';
import { limitsOf } from './explore';
import type { Ground, Stop } from './explore.types';
import type { Moment } from './simulator';
import { hasReached, lowestFor, placeOf } from './where';

/** One move of a way and where it has to end. It can be sent to another thread. */
export interface Leg {
  readonly move: ProMove;
  /** Where it ends: a slope counts as one place. */
  readonly group: string;
  /** Surfaces before and after it. Null in the air after a spawn. */
  readonly from: number | null;
  readonly to: number | null;
  readonly isAir: boolean;
  /** Whether it stands still after it, before the next one. */
  readonly rests: boolean;
  /** Whether it ends on ground, where one can stand still. */
  readonly isFloor: boolean;
  /** The last one of a stage: it has to reach the end of it. */
  readonly isGoal: boolean;
}

/** The moves from the first moment to this one. */
function movesTo(stop: Stop): Stop[] {
  const stops: Stop[] = [];
  for (let at: Stop | null = stop; at !== null && at.by !== null; at = at.by.from) stops.unshift(at);
  return stops;
}

/** The moves up to the end of a stage, without the touch down after the spawn. */
export function legsOf(stop: Stop): Leg[] {
  const legs: Leg[] = [];
  for (const { by, place } of movesTo(stop).slice(1)) {
    if (by === null) continue;
    const last = legs.at(-1);
    if (by.move !== null) legs.push(legTo(by.from, by.move, place, false));
    else if (last !== undefined) legs[legs.length - 1] = { ...last, rests: true };
  }
  return legs.map((leg, index) => (index === legs.length - 1 ? { ...leg, isGoal: true } : leg));
}

export function legTo(from: Stop, move: ProMove, { group, surface, isAir }: Stop['place'], isGoal: boolean): Leg {
  return { move, group, from: from.place.surface?.id ?? null, to: surface?.id ?? null, isAir, rests: false, isFloor: !isAir && surface?.kind === 'floor', isGoal };
}

/** Whether a move only goes about on one floor. */
export const isHop = ({ isFloor, isGoal, from, to }: Leg): boolean => isFloor && !isGoal && from === to;

/** Plays one move, with the errors of a person of this size, 0 for none. The moment it ends in, or null when it did not work. */
export function playLeg({ simulator, surfaces, random, stage }: Ground, from: Moment, { move, group, from: left, to, isAir, rests, isGoal }: Leg, errors: number): Moment | null {
  const surface = (id: number | null): Surface | null => (id === null ? null : (surfaces.all[id] ?? null));
  const limits = limitsOf(move, isGoal || isAir ? -Infinity : lowestFor(surfaces, from, surface(to)) - EXPLORE.dip);
  const outcome = errors === 0 ? simulator.play(from, move, limits) : simulator.play(from, slip(move, random, errors), limits, slipState(random, errors));
  if (outcome.kind === 'failed') return null;
  if (hasReached(simulator, outcome.moment, stage)) return outcome.moment;
  if (isGoal) return null;
  const isThere = (moment: Moment, was: Surface | null, isLanding: boolean): boolean => placeOf(surfaces, moment, was, isLanding).group === group;
  if (!isThere(outcome.moment, surface(left), move.kind === 'flight')) return null;
  if (!rests) return outcome.moment;
  const still = simulator.rest(outcome.moment, STAND);
  return still !== null && isThere(still, null, false) ? still : null;
}
