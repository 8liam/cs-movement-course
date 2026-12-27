import { isMapId, readMap } from '../map-file/read-map';
import type { MapEntry, MapStore, Revision, StoreFailure, StoreResult, StoredMap } from './map-store.types';
import { NEEDS_ID } from './memory-store.config';

export interface MemoryStoreOptions {
  /** The text of each map, by its id. */
  readonly maps?: Readonly<Record<string, string>>;
  /** Hears of every change with all the texts, for example to keep them somewhere. */
  readonly onChange?: (maps: Readonly<Record<string, string>>) => void;
}

/** A store that lives as long as the page. For tests, and for trying the editor without a server. */
export interface MemoryStore extends MapStore {
  /** Changes a file the way another program would. Null deletes it. */
  writeOutside(id: string, text: string | null): void;
  /** Nobody answers from now on, or again. */
  setOffline(isOffline: boolean): void;
  textOf(id: string): string | undefined;
}

function done<Value>(value: Value): StoreResult<Value> {
  return { ok: true, value };
}

function entry({ id, revision }: StoredMap): MapEntry {
  return { id, revision };
}

export function memoryStore({ maps = {}, onChange }: MemoryStoreOptions = {}): MemoryStore {
  const files = new Map<string, StoredMap>();
  const watchers = new Set<(id: string) => void>();
  let count = 0;
  let isOffline = false;

  const nextRevision = (): Revision => `memory-${++count}`;
  const put = (id: string, text: string): StoredMap => {
    const file = { id, text, revision: nextRevision() };
    files.set(id, file);
    return file;
  };
  const tell = (): void => onChange?.(Object.fromEntries([...files].map(([id, { text }]) => [id, text])));
  /** Null when the file is as the caller last saw it. */
  const trouble = (id: string, base: Revision): StoreFailure | null => {
    const current = files.get(id) ?? null;
    return current?.revision === base ? null : { ok: false, reason: 'changed', current };
  };
  const answer = async <Value>(work: () => StoreResult<Value>): Promise<StoreResult<Value>> => {
    // Never at once, as with a real one.
    await Promise.resolve();
    return isOffline ? { ok: false, reason: 'offline' } : work();
  };

  for (const [id, text] of Object.entries(maps)) put(id, text);

  return {
    list: () => answer(() => done([...files.values()].map(entry))),
    load: (id) => answer(() => {
      const file = files.get(id);
      return file === undefined ? { ok: false, reason: 'changed', current: null } : done(file);
    }),
    save: (id, text, base) => answer(() => {
      if (!isMapId(id)) return { ok: false, reason: 'refused', messages: [NEEDS_ID] };
      if (base === null && files.has(id)) return { ok: false, reason: 'exists' };
      const failure = base === null ? null : trouble(id, base);
      if (failure !== null) return failure;
      const reading = readMap(text);
      if (!reading.ok) return { ok: false, reason: 'refused', messages: reading.problems.map(({ message }) => message) };
      const saved = entry(put(id, text));
      tell();
      return done(saved);
    }),
    rename: (id, to, base) => answer(() => {
      if (!isMapId(to)) return { ok: false, reason: 'refused', messages: [NEEDS_ID] };
      if (files.has(to)) return { ok: false, reason: 'exists' };
      const failure = trouble(id, base);
      if (failure !== null) return failure;
      const saved = entry(put(to, files.get(id)?.text ?? ''));
      files.delete(id);
      tell();
      return done(saved);
    }),
    remove: (id, base) => answer(() => {
      const failure = trouble(id, base);
      if (failure !== null) return failure;
      files.delete(id);
      tell();
      return done(null);
    }),
    watch: (onFile) => {
      watchers.add(onFile);
      return () => watchers.delete(onFile);
    },
    writeOutside: (id, text) => {
      if (text === null) files.delete(id);
      else put(id, text);
      tell();
      for (const watcher of watchers) watcher(id);
    },
    setOffline: (isOff) => {
      isOffline = isOff;
    },
    textOf: (id) => files.get(id)?.text,
  };
}
