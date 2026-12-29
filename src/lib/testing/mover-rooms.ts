import type { MapFile, MapPart, PartOf } from '../map-file/map-file.types';
import { roomOf } from '../map-file/lay-map';
import type { RoomDefinition } from '../room/room.types';
import { mapWith } from './map-files';

type PlatformPlan = Partial<Omit<PartOf<'platform'>, 'type'>>;

/** A slab of 128 by 16 by 128 with its top at 16, in front of the spawn. */
export function platform(plan: PlatformPlan = {}): PartOf<'platform'> {
  return { id: 'lift', type: 'platform', min: [-64, 0, -200], max: [64, 16, -72], travel: [0, 128, 0], seconds: 2, ...plan };
}

/** Low above the floor, right in front of the spawn, pushing up. */
export function booster(plan: Partial<Omit<PartOf<'booster'>, 'type' | 'id'>> = {}): PartOf<'booster'> {
  return { id: 'pad', type: 'booster', min: [-64, 0, -200], max: [64, 8, -72], pitch: 90, speed: 600, ...plan };
}

/** A floor of 4,000 by 4,000 with these on it, the start around the spawn and the finish at the far end. */
export function moverMap(parts: readonly MapPart[], more: Partial<Omit<MapFile, 'parts'>> = {}): MapFile {
  const map = mapWith();
  return {
    ...map,
    zones: [
      { id: 'start', type: 'start', min: [-64, 0, -32], max: [64, 96, 64] },
      { id: 'finish', type: 'finish', min: [-2000, 0, -2000], max: [2000, 96, -1900] },
    ],
    ...more,
    parts: [{ id: 'floor', type: 'block', min: [-2000, -16, -2000], max: [2000, 0, 2000] }, ...parts],
  };
}

export function moverRoom(parts: readonly MapPart[], more: Partial<Omit<MapFile, 'parts'>> = {}): RoomDefinition {
  return roomOf('movers', moverMap(parts, more));
}
