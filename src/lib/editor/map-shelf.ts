import { emptyMap } from '../map-file/empty-map';
import { LIMITS } from '../map-file/map-file.config';
import type { MapFile } from '../map-file/map-file.types';
import { idProblem } from '../map-folder/map-id';
import { readMap } from '../map-file/read-map';
import { writeMap } from '../map-file/write-map';
import type { MapEntry, MapStore, StoreFailure } from '../map-store/map-store.types';
import { MOST_TRIES, SHELF_TEXT, USUAL_ID } from './map-shelf.config';

export interface ShelfEntry {
  readonly id: string;
  /** Null for a file that has errors. */
  readonly title: string | null;
  readonly mode: MapFile['mode'] | null;
}

/** The id of the map it is about, or why it was not done, for people. */
export type ShelfResult = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly message: string };

/** `Über Hop` becomes `uber-hop`. */
export function idFor(title: string): string {
  const id = title.toLowerCase().normalize('NFKD').replaceAll(/[\p{M}'’]/gu, '').replaceAll(/[^a-z0-9]+/g, '-').slice(0, LIMITS.id).replaceAll(/^-+|-+$/g, '');
  return idProblem(id) === null ? id : USUAL_ID;
}

/** A title that no map has yet: "My map", then "My map 2". */
export function freshTitle(wanted: string, titles: readonly (string | null)[]): string {
  let count = 1;
  const title = (): string => (count === 1 ? wanted : `${wanted} ${count}`);
  while (titles.includes(title())) count++;
  return title();
}

function numbered(id: string, count: number): string {
  return count === 1 ? id : `${id.slice(0, LIMITS.id - `${count}`.length - 1)}-${count}`;
}

function whyNot(failure: StoreFailure, id: string): ShelfResult {
  switch (failure.reason) {
    case 'refused':
      return { ok: false, message: failure.messages.join(' ') };
    case 'exists':
      return { ok: false, message: SHELF_TEXT.taken(id) };
    case 'changed':
      return { ok: false, message: SHELF_TEXT.changed };
    default:
      return { ok: false, message: SHELF_TEXT.offline };
  }
}

/** All maps of a project: makes, copies, renames and removes them. A title can be used twice, an id can not. */
export class MapShelf {
  private readonly store: MapStore;

  constructor(store: MapStore) {
    this.store = store;
  }

  /** Null when nobody answers. */
  async list(): Promise<readonly ShelfEntry[] | null> {
    const list = await this.store.list();
    if (!list.ok) return null;
    return Promise.all(list.value.map(async ({ id }): Promise<ShelfEntry> => {
      const loaded = await this.store.load(id);
      const reading = loaded.ok ? readMap(loaded.value.text) : null;
      return reading?.ok === true ? { id, title: reading.map.title, mode: reading.map.mode } : { id, title: null, mode: null };
    }));
  }

  make(title: string, mode: MapFile['mode']): Promise<ShelfResult> {
    return this.add({ ...emptyMap(mode), title: title.trim() });
  }

  async copy(id: string): Promise<ShelfResult> {
    const loaded = await this.store.load(id);
    if (!loaded.ok) return whyNot(loaded, id);
    const reading = readMap(loaded.value.text);
    if (!reading.ok) return { ok: false, message: SHELF_TEXT.broken };
    const { map } = reading;
    return this.add({ ...map, title: SHELF_TEXT.copyOf(map.title).slice(0, LIMITS.title) });
  }

  /** Changes the title, and the name of the file along with it. */
  async rename(id: string, wanted: string): Promise<ShelfResult> {
    const title = wanted.trim();
    if (title === '') return { ok: false, message: SHELF_TEXT.noTitle };
    const loaded = await this.store.load(id);
    if (!loaded.ok) return whyNot(loaded, id);
    const reading = readMap(loaded.value.text);
    if (!reading.ok) return { ok: false, message: SHELF_TEXT.broken };
    if (title === reading.map.title) return { ok: true, id };
    const saved = await this.store.save(id, writeMap({ ...reading.map, title }), loaded.value.revision);
    if (!saved.ok) return whyNot(saved, id);
    // It has the id of its new title already, or that with a number.
    if (idFor(title) === id) return { ok: true, id };
    return this.firstFree(idFor(title), (to) => this.store.rename(id, to, saved.value.revision));
  }

  async remove(id: string): Promise<ShelfResult> {
    const loaded = await this.store.load(id);
    if (!loaded.ok) return whyNot(loaded, id);
    const removed = await this.store.remove(id, loaded.value.revision);
    return removed.ok ? { ok: true, id } : whyNot(removed, id);
  }

  private add(map: MapFile): Promise<ShelfResult> {
    if (map.title === '') return Promise.resolve({ ok: false, message: SHELF_TEXT.noTitle });
    return this.firstFree(idFor(map.title), (id) => this.store.save(id, writeMap(map), null));
  }

  private async firstFree(id: string, work: (id: string) => ReturnType<MapStore['save']>): Promise<ShelfResult> {
    let result: Awaited<ReturnType<MapStore['save']>> = { ok: false, reason: 'exists' };
    for (let count = 1; count <= MOST_TRIES; count++) {
      const name = numbered(id, count);
      // One after the other, because the next name is only of use when this one is taken.
      // oxlint-disable-next-line no-await-in-loop
      result = await work(name);
      if (result.ok) return { ok: true, id: (result.value satisfies MapEntry).id };
      if (result.reason !== 'exists') return whyNot(result, name);
    }
    return whyNot(result, id);
  }
}
