import type { LoadChecker } from '../lib/editor/person-check.types';
import type { MapStore } from '../lib/map-store/map-store.types';

export interface EditorOptions {
  readonly store: MapStore;
  /** The id of the map to open. Without it there is none yet. */
  readonly open?: string;
  readonly parent?: HTMLElement;
  /** Gets what answers "Can a person do it?". Without it that is the one of this package, and with null there is none. */
  readonly loadChecker?: LoadChecker | null;
  /** The repository on GitHub that maps are published to, as `owner/repository`. Without it, or with false, there is no button for that. */
  readonly leaderboard?: string | false;
  /** Another map is on the page, or none (null) while there is no map. */
  readonly onOpen?: (id: string | null) => void;
}

/** What the workshop needs from `cs-movement-course/editor`. */
export interface EditorModule {
  startEditor(options: EditorOptions): unknown;
}
