import type { MapStore } from '../map-store/map-store.types';

/** The maps of a project on the disk. Changes on the disk are told by whoever watches it. */
export interface MapFolder extends Omit<MapStore, 'watch'> {
  /** The names of all files that look like a map, also those with a name that is not allowed. */
  files(): Promise<readonly string[]>;
}
