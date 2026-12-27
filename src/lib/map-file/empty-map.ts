import { EMPTY_TITLE, FIRST_PARTS, START } from './empty-map.config';
import { MAP_VERSION } from './map-file.config';
import type { MapFile } from './map-file.types';

/** What a new project begins with: a start, one part of the mode and a finish. It can be played as it is. */
export function emptyMap(mode: MapFile['mode']): MapFile {
  const { parts, zones } = FIRST_PARTS[mode];
  return {
    version: MAP_VERSION,
    title: EMPTY_TITLE,
    mode,
    movement: mode,
    spawn: START.spawn,
    parts: [...START.parts, ...parts],
    zones: [...START.zones, ...zones],
    signs: [],
  };
}
