import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '../map-store/memory-store';
import type { MemoryStore } from '../map-store/memory-store';
import { mapWith } from '../testing/map-files';
import { MemoryStorage } from '../testing/memory-storage';
import { writeMap } from '../map-file/write-map';
import { Drafts } from './drafts';
import type { Draft } from './drafts';
import { DRAFT_PREFIX, SAVE_TEXT, SAVE_TIMES } from './save.config';
import { SaveKeeper } from './save-keeper';
import type { SaveState } from './save-keeper';

const FIRST = writeMap(mapWith({ title: 'First' }));
const SECOND = writeMap(mapWith({ title: 'Second' }));
const THIRD = writeMap(mapWith({ title: 'Third' }));
const FOURTH = writeMap(mapWith({ title: 'Fourth' }));

const draft = (text: string, at: number): Draft => ({ text, base: null, at });
/** The newest copy that any page kept. */
const kept = (drafts: Drafts): string | undefined => drafts.all('one')[0]?.text;

interface Desk {
  readonly store: MemoryStore;
  readonly drafts: Drafts;
  readonly keeper: SaveKeeper;
  readonly states: SaveState['kind'][];
  readonly write: (text: string) => void;
}

const BLOCKED = (): never => {
  throw new Error('blocked');
};

function newDrafts(place = new MemoryStorage()): Drafts {
  return new Drafts(() => place);
}

async function openDesk({ store = memoryStore({ maps: { one: FIRST } }), drafts = newDrafts() }: Partial<Pick<Desk, 'store' | 'drafts'>> = {}): Promise<Desk> {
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
    expect(kept(drafts)).toBe(SECOND);
    await rest();
    expect(kept(drafts)).toBe(SECOND);
    store.setOffline(false);
    await vi.advanceTimersByTimeAsync(SAVE_TIMES.retry + 10);
    expect(store.textOf('one')).toBe(SECOND);
    expect(kept(drafts)).toBeUndefined();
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
    expect(kept(drafts)).toBe(SECOND);
    await keeper.keepMine();
    expect(store.textOf('one')).toBe(SECOND);
    expect(keeper.state.kind).toBe('saved');
  });

  it('takes the file when asked', async () => {
    const { store, drafts, keeper, write } = await openDesk();
    store.writeOutside('one', THIRD);
    await vi.advanceTimersByTimeAsync(0);
    expect(keeper.state.kind).toBe('changed');
    expect(keeper.takeTheirs((text) => {
      write(text);
      return true;
    })).toBe(true);
    await rest();
    expect(keeper.state.kind).toBe('saved');
    expect(store.textOf('one')).toBe(THIRD);
    expect(kept(drafts)).toBeUndefined();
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
    expect(kept(drafts)).toBeUndefined();
    const again = await openDesk();
    again.write(SECOND);
    again.keeper.dispose();
    expect(kept(again.drafts)).toBe(SECOND);
    write(SECOND);
  });

  it('takes the file as it is now, also when it changed again while someone was asked', async () => {
    const { store, keeper, write } = await openDesk();
    write(SECOND);
    store.writeOutside('one', FOURTH);
    await vi.advanceTimersByTimeAsync(0);
    store.writeOutside('one', THIRD);
    await vi.advanceTimersByTimeAsync(0);
    const shown: string[] = [];
    keeper.takeTheirs((text) => {
      shown.push(text);
      write(text);
      return true;
    });
    await rest();
    expect(shown).toEqual([THIRD]);
    expect(store.textOf('one')).toBe(THIRD);
    expect(keeper.state.kind).toBe('saved');
  });

  it('goes on asking when the file can not be shown', async () => {
    const { store, keeper, write } = await openDesk();
    write(SECOND);
    store.writeOutside('one', '{}');
    await vi.advanceTimersByTimeAsync(0);
    expect(keeper.takeTheirs(() => false)).toBe(false);
    await rest();
    expect(keeper.state.kind).toBe('changed');
    expect(store.textOf('one')).toBe('{}');
  });

  it('leaves what another page kept of the same map alone', async () => {
    const place = new MemoryStorage();
    const store = memoryStore({ maps: { one: FIRST } });
    const [one, other] = [await openDesk({ store, drafts: newDrafts(place) }), await openDesk({ store, drafts: newDrafts(place) })];
    one.write(SECOND);
    one.keeper.dispose();
    other.write(THIRD);
    await rest();
    expect(store.textOf('one')).toBe(THIRD);
    expect(other.drafts.all('one').map(({ text }) => text)).toEqual([SECOND]);
  });

  it('says so when the browser keeps no copy', async () => {
    const { store, keeper, write } = await openDesk({ drafts: new Drafts(BLOCKED) });
    store.setOffline(true);
    write(SECOND);
    await rest();
    expect(keeper.state).toEqual({ kind: 'failed', messages: [SAVE_TEXT.offlineAndNoCopy] });
  });
});

describe('the copies of unsaved work', () => {
  it('gives those of every page, the newest first', () => {
    const place = new MemoryStorage();
    // As version 0.2.0 kept it, and some other things.
    place.setItem(`${DRAFT_PREFIX}one`, JSON.stringify(draft('old', 1)));
    place.setItem(`${DRAFT_PREFIX}one-more`, JSON.stringify(draft('of another map', 5)));
    place.setItem(`${DRAFT_PREFIX}one/broken`, '{');
    const [first, second] = [newDrafts(place), newDrafts(place)];
    first.keep('one', draft('first', 2));
    second.keep('one', draft('second', 3));
    expect(first.all('one').map(({ text }) => text)).toEqual(['second', 'first', 'old']);
    first.drop('one');
    expect(first.all('one').map(({ text }) => text)).toEqual(['second', 'old']);
    first.dropAll('one');
    expect([...place.entries.keys()]).toEqual([`${DRAFT_PREFIX}one-more`]);
  });

  it('works without a place for them', () => {
    const drafts = new Drafts(BLOCKED);
    expect(drafts.all('one')).toEqual([]);
    expect(drafts.keep('one', draft('', 0))).toBe(false);
    drafts.drop('one');
    drafts.dropAll('one');
  });
});
