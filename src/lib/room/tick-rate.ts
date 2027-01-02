import { DEFAULT_TICK_RATE, TICKS_PER_SECOND } from './room.config';
import type { RoomDefinition, TickRate } from './room.types';

/** The rate that everybody plays this map at. */
export function tickRateOf({ tickRate = DEFAULT_TICK_RATE }: Pick<RoomDefinition, 'tickRate'>): TickRate {
  return tickRate;
}

/** How many ticks a second really has at this rate. All sums with time take this one, as 66 is a name. */
export function perSecond(tickRate: TickRate): number {
  return TICKS_PER_SECOND[tickRate];
}
