import type { BuiltRoom } from '../../lib/map/map.types';
import { layMap } from '../../lib/map-file/lay-map';
import { mapHash } from '../../lib/map-file/map-hash';
import { readMap } from '../../lib/map-file/read-map';
import { CHECK_TEXT } from '../check.config';
import { Lab } from '../search/lab';
import type { Setup } from './messages.schema';

/** What a thread has in front of it for all of its work. */
export interface Table {
  readonly room: BuiltRoom;
  readonly hash: string;
  readonly tickRate: 64 | 128;
  readonly lab: Lab;
}

/** Reads the map, or says why there is nothing to check. */
export function openTable({ map: text, tickRate }: Omit<Setup, 'kind'>): Table | string {
  const reading = readMap(text);
  if (!reading.ok) return CHECK_TEXT.badMap(reading.problems.map(({ message }) => message).join(' '));
  const room = layMap(reading.map);
  if (room.definition.score !== 'time') return CHECK_TEXT.noClock;
  return { room, hash: mapHash(room), tickRate, lab: new Lab(room, tickRate) };
}
