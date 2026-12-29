import type { Point } from '../geometry/geometry.types';
import type { BuiltPlatform } from '../room/room.types';

type Way = Pick<BuiltPlatform, 'travel' | 'seconds' | 'wait' | 'offset'>;

const rideOf = ({ seconds }: Pick<Way, 'seconds'>, tickRate: number): number => Math.max(1, Math.round(seconds * tickRate));
const restOf = ({ wait }: Pick<Way, 'wait'>, tickRate: number): number => Math.round(wait * tickRate);

/** Ticks until a platform is back where it was, on the same way. */
export function roundOf(way: Pick<Way, 'seconds' | 'wait'>, tickRate: number): number {
  return 2 * (rideOf(way, tickRate) + restOf(way, tickRate));
}

/**
 * How much of its way a platform has behind it, from 0 to 1, so many ticks after the spawn. It waits, goes,
 * waits and comes back. All times are whole ticks, so between two ticks it goes straight on, and a picture
 * may ask for a part of a tick.
 */
export function progressAt(way: Way, ticks: number, tickRate: number): number {
  const ride = rideOf(way, tickRate);
  const rest = restOf(way, tickRate);
  const round = 2 * (ride + rest);
  const at = (ticks + Math.round(way.offset * tickRate)) % round;
  if (at <= rest) return 0;
  if (at < rest + ride) return (at - rest) / ride;
  if (at <= 2 * rest + ride) return 1;
  return (round - at) / ride;
}

/** How far it is from where its way begins. */
export function shiftAt(way: Way, ticks: number, tickRate: number): Point {
  const progress = progressAt(way, ticks, tickRate);
  const [x, y, z] = way.travel;
  return [x * progress, y * progress, z * progress];
}
