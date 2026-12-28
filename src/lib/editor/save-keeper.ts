import type { MapStore, Revision, StoreResult, StoredMap } from '../map-store/map-store.types';
import type { Drafts } from './drafts';
import { SAVE_TEXT, SAVE_TIMES } from './save.config';

/**
 * saved: the file is what is on the screen. waiting: it will be saved in a moment. failed: it was not, and
 * why. changed: someone else changed the file, and a person has to choose.
 */
export type SaveState =
  | { readonly kind: 'saved' }
  | { readonly kind: 'waiting' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'failed'; readonly messages: readonly string[] }
  /** `theirs` is null when the file is gone. */
  | { readonly kind: 'changed'; readonly theirs: StoredMap | null };

export interface SaveOptions {
  readonly store: MapStore;
  readonly drafts: Drafts;
  readonly file: StoredMap;
  /** The text of the map as it is now. */
  readonly textOf: () => string;
  readonly onState: (state: SaveState) => void;
  readonly now?: () => number;
}

type Timer = ReturnType<typeof setTimeout>;

/** Gets the work into the file, and says how that is going. Until it is in there, the browser has a copy. */
export class SaveKeeper {
  private readonly options: SaveOptions;
  private readonly now: () => number;
  private readonly stopWatching: () => void;
  private base: Revision | null;
  /** What is in the file, as far as anyone knows. */
  private savedText: string;
  private current: SaveState = { kind: 'saved' };
  private saveTimer: Timer | undefined;
  private draftTimer: Timer | undefined;
  /** Counts what the person did, to see whether there was more while something was being saved. */
  private changes = 0;
  /** How many of them are in the file. */
  private savedChanges = 0;
  private isSaving = false;
  private writing: Promise<void> = Promise.resolve();
  private isDisposed = false;

  constructor(options: SaveOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
    this.base = options.file.revision;
    this.savedText = options.file.text;
    this.stopWatching = options.store.watch((id) => {
      if (id === this.id) void this.look();
    });
  }

  get state(): SaveState {
    return this.current;
  }

  /** Did the person change something that is not in the file? */
  get hasOwnWork(): boolean {
    return this.hasWork && this.changes > this.savedChanges;
  }

  /** Is there work that is not in the file, or a file that is not on the screen? */
  get hasWork(): boolean {
    return this.current.kind !== 'saved';
  }

  private get id(): string {
    return this.options.file.id;
  }

  /** The map is another one than before. Saves it in a moment. */
  touch(): void {
    this.changes++;
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => this.keepDraft(), SAVE_TIMES.draft);
    // While someone has to choose, nothing is written over the file.
    if (this.current.kind === 'changed') return;
    if (!this.isSaving) this.show({ kind: 'waiting' });
    this.plan(SAVE_TIMES.rest);
  }

  /** Saves at once. */
  async save(): Promise<void> {
    clearTimeout(this.saveTimer);
    if (this.isSaving || this.isDisposed || this.current.kind === 'changed') return;
    const text = this.options.textOf();
    if (text === this.savedText && this.base !== null) {
      this.finish();
      return;
    }
    this.writing = this.write(text);
    await this.writing;
  }

  /** Saves, and waits for it, also when it was busy with that. Is all work of the person in the file then? */
  async flush(): Promise<boolean> {
    if (this.isSaving) await this.writing;
    await this.save();
    return !this.hasOwnWork;
  }

  /** Writes the copy in the browser now, for a page that may go away. False when the browser would not keep it. */
  keepDraft(): boolean {
    clearTimeout(this.draftTimer);
    // A file can be written in another way than the editor does it. That alone is no work.
    if (this.isDisposed || !this.hasWork) return true;
    const text = this.options.textOf();
    if (text !== this.savedText) return this.options.drafts.keep(this.id, { text, base: this.base, at: this.now() });
    this.options.drafts.drop(this.id);
    return true;
  }

  /** The person wants what they have, and not what is in the file now. */
  async keepMine(): Promise<void> {
    if (this.current.kind !== 'changed') return;
    const { theirs } = this.current;
    this.base = theirs?.revision ?? null;
    this.savedText = theirs?.text ?? '';
    this.current = { kind: 'waiting' };
    await this.save();
  }

  /**
   * The person takes what is in the file now. `show` puts that on the screen, which is no change to save, or
   * says false when it can not. Gives back what `show` said.
   */
  takeTheirs(show: (text: string) => boolean): boolean {
    if (this.current.kind !== 'changed' || this.current.theirs === null) return false;
    const { revision, text } = this.current.theirs;
    if (!show(text)) return false;
    this.base = revision;
    this.savedText = text;
    this.savedChanges = this.changes;
    this.finish();
    return true;
  }

  dispose(): void {
    if (this.hasWork) this.keepDraft();
    this.isDisposed = true;
    clearTimeout(this.saveTimer);
    clearTimeout(this.draftTimer);
    this.stopWatching();
  }

  private plan(wait: number): void {
    clearTimeout(this.saveTimer);
    if (!this.isDisposed) this.saveTimer = setTimeout(() => void this.save(), wait);
  }

  private async write(text: string): Promise<void> {
    const before = this.changes;
    this.isSaving = true;
    this.show({ kind: 'saving' });
    const result = await this.ask(() => this.options.store.save(this.id, text, this.base));
    this.isSaving = false;
    if (this.isDisposed) return;
    if (result.ok) {
      this.base = result.value.revision;
      this.savedText = text;
      this.savedChanges = before;
      if (this.changes === before) this.finish();
      else this.touch();
      return;
    }
    switch (result.reason) {
      case 'changed':
        this.meet(result.current);
        return;
      case 'exists':
        // There was no file a moment ago, and now there is.
        await this.look();
        return;
      case 'refused':
        this.fail(result.messages.length === 0 ? [SAVE_TEXT.refused] : result.messages);
        return;
      case 'offline':
        this.fail([this.keepDraft() ? SAVE_TEXT.offline : SAVE_TEXT.offlineAndNoCopy]);
        this.plan(SAVE_TIMES.retry);
    }
  }

  /** Something happened to the file. Often that is only the echo of what was saved here. */
  private async look(): Promise<void> {
    const result = await this.ask(() => this.options.store.load(this.id));
    if (this.isDisposed || this.isSaving) return;
    if (result.ok) this.meet(result.value);
    else if (result.reason === 'changed') this.meet(result.current);
  }

  private meet(theirs: StoredMap | null): void {
    if (theirs !== null && (theirs.text === this.savedText || theirs.text === this.options.textOf())) {
      this.base = theirs.revision;
      this.savedText = theirs.text;
      if (this.current.kind === 'changed') this.current = { kind: 'waiting' };
      if (theirs.text === this.options.textOf()) this.finish();
      else if (this.changes > 0) this.touch();
      return;
    }
    clearTimeout(this.saveTimer);
    this.show({ kind: 'changed', theirs });
    this.keepDraft();
  }

  private finish(): void {
    this.savedChanges = this.changes;
    clearTimeout(this.saveTimer);
    clearTimeout(this.draftTimer);
    this.options.drafts.drop(this.id);
    this.show({ kind: 'saved' });
  }

  private fail(messages: readonly string[]): void {
    this.keepDraft();
    this.show({ kind: 'failed', messages });
  }

  private show(state: SaveState): void {
    this.current = state;
    this.options.onState(state);
  }

  /** A store that breaks is as good as one that does not answer. */
  private async ask<Value>(work: () => Promise<StoreResult<Value>>): Promise<StoreResult<Value>> {
    try {
      return await work();
    } catch {
      return { ok: false, reason: 'offline' };
    }
  }
}
