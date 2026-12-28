import { RawText } from '../components/editor/raw-text/raw-text.component';
import { RAW_TEXT } from '../components/editor/raw-text/raw-text.config';
import type { Drafts } from '../lib/editor/drafts';
import { SAVE_TIMES } from '../lib/editor/save.config';
import type { MapStore, StoreFailure, StoredMap } from '../lib/map-store/map-store.types';

export interface RepairOptions {
  readonly store: MapStore;
  readonly drafts: Drafts;
  readonly file: StoredMap;
  /** What was typed here before the page went away, or null. */
  readonly typed: string | null;
  readonly whyNot: (failure: StoreFailure) => string;
  /** The file is a map again. */
  readonly onMended: (file: StoredMap) => Promise<void>;
}

export interface Repair {
  readonly root: HTMLElement;
  readonly close: () => void;
}

/** The page for a file that is no map. What is typed there is kept in the browser until it is in the file. */
export function openRepair({ store, drafts, file: { id, text, revision: first }, typed, whyNot, onMended }: RepairOptions): Repair {
  let revision = first;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new AbortController();
  const { signal } = listeners;

  const keep = (): void => {
    clearTimeout(timer);
    const { ownText } = page;
    if (ownText === null) drafts.drop(id);
    else drafts.keep(id, { text: ownText, base: revision, at: Date.now() });
  };
  const page = new RawText({
    id,
    text,
    typed,
    onTyped: () => {
      clearTimeout(timer);
      timer = setTimeout(keep, SAVE_TIMES.draft);
    },
    onFixed: async (fixed) => {
      const saved = await store.save(id, fixed, revision);
      if (saved.ok) {
        clearTimeout(timer);
        drafts.drop(id);
        await onMended({ ...saved.value, text: fixed });
        return null;
      }
      if (saved.reason === 'changed' && saved.current !== null) {
        ({ revision } = saved.current);
        page.meet(saved.current.text);
        return page.ownText === null ? null : RAW_TEXT.bothChanged;
      }
      return whyNot(saved);
    },
  });
  const stopWatching = store.watch((changed) => {
    if (changed !== id) return;
    void store.load(id).then((loaded) => {
      if (!loaded.ok || signal.aborted) return;
      ({ revision } = loaded.value);
      page.meet(loaded.value.text);
    });
  });
  window.addEventListener('beforeunload', (event) => {
    if (page.ownText === null) return;
    keep();
    event.preventDefault();
  }, { signal });
  window.addEventListener('pagehide', keep, { signal });
  return {
    root: page.root,
    close: () => {
      clearTimeout(timer);
      listeners.abort();
      stopWatching();
    },
  };
}
