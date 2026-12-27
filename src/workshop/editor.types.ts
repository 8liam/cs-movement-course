import type { MapStore } from '../lib/map-store/map-store.types';

export interface EditorOptions {
  readonly store: MapStore;
  /** The id of the map to open. Without it there is none yet. */
  readonly open?: string;
  readonly parent?: HTMLElement;
}

/** What the workshop needs from `cs-movement-course/editor`. */
export interface EditorModule {
  startEditor(options: EditorOptions): unknown;
}
