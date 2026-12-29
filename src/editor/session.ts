import { ask } from '../components/editor/dialog/dialog.component';
import { buildFirstMap } from '../components/editor/first-map/first-map.component';
import { Drafts } from '../lib/editor/drafts';
import { MapShelf } from '../lib/editor/map-shelf';
import type { ShelfResult } from '../lib/editor/map-shelf';
import { threadsFor } from '../lib/editor/person-check';
import type { CheckSurroundings, LoadChecker } from '../lib/editor/person-check.types';
import type { MapFile } from '../lib/map-file/map-file.types';
import { readMap } from '../lib/map-file/read-map';
import { writeMap } from '../lib/map-file/write-map';
import type { MapStore, StoreFailure, StoredMap } from '../lib/map-store/map-store.types';
import { button, el } from '../utils/dom';
import { LOOK_AGAIN, SHELL_TEXT } from './editor.config';
import type { EditorExtensions, MapDesk } from './extensions.types';
import { EditorRuns } from './player-runs';
import { openRepair } from './repair';
import { Workspace } from './workspace';

/** Work that was not saved and that the person goes on with. */
interface OwnWork {
  readonly text: string;
  /** Null when the text has something wrong in it. */
  readonly map: MapFile | null;
}

function whyNot(failure: StoreFailure, id: string): string {
  if (failure.reason === 'refused') return failure.messages.join(' ');
  return failure.reason === 'exists' ? `There is a map "${id}" already.` : SHELL_TEXT.offline;
}

export interface SessionOptions {
  readonly root: HTMLElement;
  readonly store: MapStore;
  readonly extensions: EditorExtensions;
  readonly loadChecker: LoadChecker | null;
  /** Where maps are published, or null for nowhere. */
  readonly repository: string | null;
  readonly onOpen?: (id: string | null) => void;
}

/** Decides what the page shows: a map, the text of a broken one, or how to make the first. */
export class Session {
  private readonly root: HTMLElement;
  private readonly store: MapStore;
  private readonly extensions: EditorExtensions;
  private readonly onOpen: (id: string | null) => void;
  private readonly repository: string | null;
  private readonly drafts = new Drafts();
  private readonly shelf: MapShelf;
  private readonly runs = new EditorRuns();
  /** What is known about any map stays while the page is open. */
  private readonly around: CheckSurroundings;
  private readonly desk: MapDesk;
  /** One map after the other is opened, copied or deleted. */
  private isBusy = false;
  /** What is on the page now, and how it goes away. */
  private close: () => void = () => undefined;
  private isDisposed = false;
  workspace: Workspace | null = null;

  constructor({ root, store, extensions, loadChecker, repository, onOpen = () => undefined }: SessionOptions) {
    this.root = root;
    this.store = store;
    this.extensions = extensions;
    this.repository = repository;
    this.onOpen = onOpen;
    this.around = { loadChecker, runs: this.runs, memory: new Map(), threads: threadsFor(navigator.hardwareConcurrency) };
    this.shelf = new MapShelf(store);
    this.desk = {
      list: () => this.shelf.list(),
      open: (id) => this.alone(() => this.turnTo(id)),
      make: (title, mode) => this.alone(() => this.openMade(this.shelf.make(title, mode))),
      copy: (id) => this.alone(() => this.openMade(this.shelf.copy(id))),
      rename: (id, title) => this.alone(() => this.rename(id, title)),
      remove: (id) => this.alone(() => this.remove(id)),
    };
  }

  /** Opens a map by its id, or the first one there is. */
  async open(id?: string): Promise<void> {
    if (id !== undefined) {
      const loaded = await this.store.load(id);
      if (loaded.ok) await this.show(loaded.value);
      else this.showTrouble(loaded.reason === 'changed' ? SHELL_TEXT.gone(id) : whyNot(loaded, id), id);
      return;
    }
    const list = await this.store.list();
    if (!list.ok) this.showTrouble(whyNot(list, ''), undefined);
    else if (list.value[0] === undefined) this.showFirst();
    else await this.open(list.value[0].id);
  }

  // -- Going from map to map --------------------------------------------------

  /** Everything that changes which maps there are begins with a file that has all of what is on the screen. */
  private async alone(work: () => Promise<string | null>): Promise<string | null> {
    if (this.isBusy) return SHELL_TEXT.busy;
    this.isBusy = true;
    try {
      if (this.workspace !== null && !(await this.workspace.leave())) return SHELL_TEXT.notSaved;
      return await work();
    } catch {
      return SHELL_TEXT.offline;
    } finally {
      this.isBusy = false;
    }
  }

  /** What is open stays until the other one is there. */
  private async turnTo(id: string): Promise<string | null> {
    const loaded = await this.store.load(id);
    if (!loaded.ok) return loaded.reason === 'changed' ? SHELL_TEXT.gone(id) : whyNot(loaded, id);
    await this.show(loaded.value);
    return null;
  }

  private async openMade(making: Promise<ShelfResult>): Promise<string | null> {
    const made = await making;
    if (!made.ok) return made.message;
    // A copy of a map that had this id before is not of this one.
    this.drafts.dropAll(made.id);
    return this.turnTo(made.id);
  }

  private async rename(id: string, title: string): Promise<string | null> {
    const renamed = await this.shelf.rename(id, title);
    if (!renamed.ok) return renamed.message;
    return id === this.workspace?.bench.id ? this.turnTo(renamed.id) : null;
  }

  private async remove(id: string): Promise<string | null> {
    const isSure = await ask(this.root, SHELL_TEXT.remove(id), SHELL_TEXT.removeLines(id), [{ value: true, name: SHELL_TEXT.removeIt, isDanger: true }, { value: false, name: SHELL_TEXT.keepIt }]);
    if (isSure !== true) return null;
    const removed = await this.shelf.remove(id);
    if (!removed.ok) return removed.message;
    if (id === this.workspace?.bench.id) await this.open();
    this.drafts.dropAll(id);
    return null;
  }

  dispose(): void {
    this.isDisposed = true;
    this.clear();
  }

  private clear(): void {
    this.close();
    this.close = () => undefined;
    this.workspace = null;
  }

  private put(node: HTMLElement, close: () => void = () => undefined): void {
    this.clear();
    if (this.isDisposed) return;
    this.root.append(node);
    this.close = () => {
      close();
      node.remove();
    };
  }

  private async show(file: StoredMap): Promise<void> {
    const reading = readMap(file.text);
    const own = await this.offerDrafts(file, reading.ok ? reading.map : null);
    const draft = own?.map ?? null;
    // The file of a map that only the copy still has right: the copy becomes the map, and saving mends the file.
    const map = reading.ok ? reading.map : draft;
    if (map === null) this.showBroken(file, own?.text ?? null);
    else this.showMap(file, map, draft);
  }

  private showMap(file: StoredMap, map: MapFile, draft: MapFile | null): void {
    this.clear();
    if (this.isDisposed) return;
    const { root, store, drafts, extensions, around, runs, repository } = this;
    const workspace = new Workspace({ root, store, maps: this.desk, drafts, file, map, draft: draft === map ? { ...map } : draft, extensions, around, runs, repository });
    this.workspace = workspace;
    this.close = () => workspace.dispose();
    this.onOpen(file.id);
  }

  /** Asks about what was kept of this map, the newest first, until one is taken. */
  private async offerDrafts(file: StoredMap, map: MapFile | null): Promise<OwnWork | null> {
    const { drafts, root } = this;
    for (const { key, ...draft } of drafts.all(file.id)) {
      if (draft.text === file.text || (map !== null && writeMap(map) === draft.text)) {
        drafts.forget(key);
        continue;
      }
      const reading = readMap(draft.text);
      // Text with errors is of use only on the page for a file with errors.
      if (!reading.ok && map !== null) continue;
      const old = reading.ok ? SHELL_TEXT.draftOld : SHELL_TEXT.draftOldText;
      const lines = [SHELL_TEXT.draftOf(new Date(draft.at).toLocaleString()), ...(draft.base === file.revision ? [] : [old])];
      const answer = await ask(root, SHELL_TEXT.draft, lines, [{ value: true, name: SHELL_TEXT.useDraft, isMain: true }, { value: false, name: SHELL_TEXT.dropDraft, isDanger: true }]);
      if (answer === false) {
        drafts.forget(key);
        continue;
      }
      // Closed without an answer: go on with it. Undo is one key away, and a lost copy is not.
      // From here on it is the work of this page.
      if (drafts.keep(file.id, draft)) drafts.forget(key);
      return { text: draft.text, map: reading.ok ? reading.map : null };
    }
    return null;
  }

  private showBroken(file: StoredMap, typed: string | null): void {
    const { store, drafts } = this;
    const { root, close } = openRepair({ store, drafts, file, typed, whyNot: (failure) => whyNot(failure, file.id), onMended: (mended) => this.show(mended) });
    this.put(root, close);
    this.onOpen(file.id);
  }

  private showFirst(): void {
    this.put(buildFirstMap(this.desk.make));
    this.onOpen(null);
  }

  private showTrouble(message: string, id: string | undefined): void {
    const again = button('ed-button ed-play', SHELL_TEXT.again, () => void this.open(id));
    const timer = setInterval(() => {
      void this.store.list().then((list) => {
        if (list.ok && (id === undefined || list.value.some((entry) => entry.id === id))) again.click();
      });
    }, LOOK_AGAIN);
    this.put(el('main', 'ed-first', el('h1', '', message), again), () => clearInterval(timer));
  }
}
