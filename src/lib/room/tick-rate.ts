import { DEFAULT_TICK_RATE } from './room.config';
import type { RoomDefinition, TickRate } from './room.types';

/** The rate that everybody plays this map at. */
export function tickRateOf({ tickRate = DEFAULT_TICK_RATE }: Pick<RoomDefinition, 'tickRate'>): TickRate {
  return tickRate;
}
