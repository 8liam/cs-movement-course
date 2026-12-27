import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '../map-store/memory-store';
import type { MemoryStore } from '../map-store/memory-store';
import { mapWith } from '../testing/map-files';
import { writeMap } from '../map-file/write-map';
import { Drafts } from './drafts';
import type { DraftPlace } from './drafts';
import { SAVE_TEXT, SAVE_TIMES } from './save.config';
import { SaveKeeper } from './save-keeper';
import type { SaveState } from './save-keeper';

const FIRST = writeMap(mapWith({ title: 'First' }));
const SECOND = writeMap(mapWith({ title: 'Second' }));
const THIRD = writeMap(mapWith({ title: 'Third' }));

class Page implements DraftPlace {
  readonly kept = new Map<string, string>();
  getItem(key: string): string | null {
    return this.kept.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.kept.set(key, value);
  }
  removeItem(key: string): void {
    this.kept.delete(key);
  }
}

interface Desk {
  readonly store: MemoryStore;
  readonly drafts: Drafts;
  readonly keeper: SaveKeeper;
  readonly states: SaveState['kind'][];
  readonly write: (text: string) => void;
}

async function openDesk(): Promise<Desk> {
  const store = memoryStore({ maps: { one: FIRST } });
  const drafts = new Drafts(new Page());
  const file = await store.load('one');
  if (!file.ok) throw new Error('No file.');
  let text = FIRST;
  const states: SaveState['kind'][] = [];
  const keeper = new SaveKeeper({ store, drafts, file: file.value, textOf: () => text, onState: ({ kind }) => states.push(kind) });
  return {
    store, drafts, keeper, states,
    write: (next) => {
      text = next;
      keeper.touch();
    },
  };
}

const rest = (): Promise<unknown> => vi.advanceTimersByTimeAsync(SAVE_TIMES.rest + 10);

describe('saving', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('saves by itself a moment after the last change', async () => {
    const { store, keeper, states, write } = await openDesk();
    write(SECOND);
    await vi.advanceTimersByTimeAsync(SAVE_TIMES.rest - 100);
    write(THIRD);
    await vi.advanceTimersByTimeAsync(SAVE_TIMES.rest - 100);
    expect(store.textOf('one')).toBe(FIRST);
    await vi.advanceTimersByTimeAsync(200);
    expect(store.textOf('one')).toBe(THIRD);
    expect(states).toEqual(['waiting', 'waiting', 'saving', 'saved']);
    expect(keeper.hasWork).toBe(false);
  });

  it('can be waited for before something else is opened', async () => {
    const { store, keeper, write } = await openDesk();
    write(SECOND);
    void keeper.save();
    write(THIRD);
    expect(await keeper.flush()).toBe(true);
    expect(store.textOf('one')).toBe(THIRD);
    store.setOffline(true);
    write(FIRST);
    expect(await keeper.flush()).toBe(false);
  });

  it('keeps a copy in the browser until the file has it', async () => {
    const { store, drafts, write } = await openDesk();
    store.setOffline(true);
    write(SECOND);
    await vi.advanceTimersByTimeAsync(SAVE_TIMES.draft + 10);
    expect(drafts.read('one')?.text).toBe(SECOND);
    await rest();
    expect(drafts.read('one')?.text).toBe(SECOND);
    store.setOffline(false);
    await vi.advanceTimersByTimeAsync(SAVE_TIMES.retry + 10);
    expect(store.textOf('one')).toBe(SECOND);
    expect(drafts.read('one')).toBeNull();
  });

  it('says why it could not save', async () => {
    const { store, keeper, write } = await openDesk();
    store.setOffline(true);
    write(SECOND);
    await rest();
    expect(keeper.state).toEqual({ kind: 'failed', messages: [SAVE_TEXT.offline] });
    store.setOffline(false);
    write('{}');
    await keeper.save();
    expect(keeper.state.kind).toBe('failed');
    expect(keeper.state.kind === 'failed' && keeper.state.messages[0]).toContain('version');
  });

  it('saves again what was changed while it was saving', async () => {
    const { store, keeper, write } = await openDesk();
    write(SECOND);
    const saving = keeper.save();
    write(THIRD);
    await saving;
    expect(store.textOf('one')).toBe(SECOND);
    await rest();
    expect(store.textOf('one')).toBe(THIRD);
    expect(keeper.state.kind).toBe('saved');
  });

  it('never writes over a file that someone else changed, until told to', async () => {
    const { store, drafts, keeper, write } = await openDesk();
    write(SECOND);
    store.writeOutside('one', THIRD);
    await rest();
    expect(keeper.state).toMatchObject({ kind: 'changed', theirs: { text: THIRD } });
    write(SECOND);
    await rest();
    await keeper.save();
    expect(store.textOf('one')).toBe(THIRD);
    expect(drafts.read('one')?.text).toBe(SECOND);
    await keeper.keepMine();
    expect(store.textOf('one')).toBe(SECOND);
    expect(keeper.state.kind).toBe('saved');
  });

  it('takes the file when asked', async () => {
    const { store, drafts, keeper, write } = await openDesk();
    store.writeOutside('one', THIRD);
    await vi.advanceTimersByTimeAsync(0);
    expect(keeper.state.kind).toBe('changed');
    keeper.tookTheirs(() => write(THIRD));
    await rest();
    expect(keeper.state.kind).toBe('saved');
    expect(store.textOf('one')).toBe(THIRD);
    expect(drafts.read('one')).toBeNull();
  });

  it('brings back a file that was deleted, when asked', async () => {
    const { store, keeper } = await openDesk();
    store.writeOutside('one', null);
    await vi.advanceTimersByTimeAsync(0);
    expect(keeper.state).toEqual({ kind: 'changed', theirs: null });
    await keeper.keepMine();
    expect(store.textOf('one')).toBe(FIRST);
  });

  it('leaves its work behind when the page goes away', async () => {
    const { drafts, keeper, write } = await openDesk();
    keeper.dispose();
    expect(drafts.read('one')).toBeNull();
    const again = await openDesk();
    again.write(SECOND);
    again.keeper.dispose();
    expect(again.drafts.read('one')?.text).toBe(SECOND);
    write(SECOND);
  });

  it('works without a place for copies', () => {
    const drafts = new Drafts({
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    });
    expect(drafts.read('one')).toBeNull();
    expect(drafts.keep('one', { text: '', base: null, at: 0 })).toBe(false);
    drafts.drop('one');
  });
});
