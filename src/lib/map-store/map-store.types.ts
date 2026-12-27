/** Names one state of a file. It changes with every change of the text, also one made outside the editor. */
export type Revision = string;

export interface MapEntry {
  readonly id: string;
  readonly revision: Revision;
}

export interface StoredMap extends MapEntry {
  readonly text: string;
}

/**
 * changed: the file is not what the editor last saw. `current` is what it is now, or null when it is gone.
 * exists: there is a map with that id already.
 * refused: the text is no valid map, or the id is not allowed. `messages` say why, for people.
 * offline: nobody answered.
 */
export type StoreFailure =
  | { readonly ok: false; readonly reason: 'changed'; readonly current: StoredMap | null }
  | { readonly ok: false; readonly reason: 'exists' }
  | { readonly ok: false; readonly reason: 'refused'; readonly messages: readonly string[] }
  | { readonly ok: false; readonly reason: 'offline' };

export type StoreResult<Value> = { readonly ok: true; readonly value: Value } | StoreFailure;

/** Where the editor keeps maps. The development server is one, a test has its own. */
export interface MapStore {
  list(): Promise<StoreResult<readonly MapEntry[]>>;
  load(id: string): Promise<StoreResult<StoredMap>>;
  /** `base` is the revision the change was made on, or null for a new map. */
  save(id: string, text: string, base: Revision | null): Promise<StoreResult<MapEntry>>;
  rename(id: string, to: string, base: Revision): Promise<StoreResult<MapEntry>>;
  remove(id: string, base: Revision): Promise<StoreResult<null>>;
  /** Calls back when a file changed, came or went by any way but this store. Returns how to stop. */
  watch(onChange: (id: string) => void): () => void;
}
