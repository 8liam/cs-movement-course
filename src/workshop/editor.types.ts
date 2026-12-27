import type { MapStore } from '../lib/map-store/map-store.types';

export interface EditorOptions {
  readonly store: MapStore;
  /** The id of the map to open. Without it there is none yet. */
  readonly open?: string;
  readonly parent?: HTMLElement;
  /** Another map is on the page, or none (null) while there is no map. */
  readonly onOpen?: (id: string | null) => void;
}

/** What the workshop needs from `cs-movement-course/editor`. */
export interface EditorModule {
  startEditor(options: EditorOptions): unknown;
}
