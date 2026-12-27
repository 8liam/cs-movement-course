import { buildRoom } from '../map/map';
import type { BuiltRoom } from '../map/map.types';
import { joinParts, roomWith } from '../map-file/lay-map';
import { DEFAULTS } from '../map-file/map-file.config';
import type { MapFile } from '../map-file/map-file.types';
import { laidPart } from './bounds';

/** The same as `layMap`, and quick for a map in which only a few parts are new. */
export function laidRoom(map: MapFile): BuiltRoom {
  return buildRoom(roomWith(DEFAULTS.id, map, joinParts(map.parts.map((part) => laidPart(part).laid))));
}
