import { HUB_ID } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { hubOf } from './hub.room';

/**
 * The rooms of a course in the order they are built. One map stands alone and is where a player
 * starts. Two or more get a hub in front, with a portal to each.
 */
export function courseRooms(definitions: readonly RoomDefinition[]): readonly RoomDefinition[] {
  if (definitions.some(({ id }) => id === HUB_ID)) {
    throw new Error(`No map can have the id "${HUB_ID}": the hall with the portals uses it.`);
  }
  return definitions.length > 1 ? [hubOf(definitions), ...definitions] : definitions;
}
