import { describe, expect, it } from 'vitest';
import { REPLAYS_MAX_TEXT, REPLAY_KEY_PREFIX } from './storage.config';
import { ReplayStore } from './replay-store';
import type { ReplayStorage } from './replay-store';

/** Holds `room` characters, like a browser that is nearly full. */
function fakeStorage(room = Infinity): ReplayStorage & { readonly entries: Map<string, string> } {
  const entries = new Map<string, string>();
  return {
    entries,
    get length() {
      return entries.size;
    },
    key: (index) => [...entries.keys()][index] ?? null,
    getItem: (key) => entries.get(key) ?? null,
    removeItem: (key) => void entries.delete(key),
    setItem: (key, value) => {
      const used = [...entries].reduce((sum, [other, text]) => sum + (other === key ? 0 : text.length), 0);
      if (used + value.length > room) throw new DOMException('Full', 'QuotaExceededError');
      entries.set(key, value);
    },
  };
}

describe('ReplayStore', () => {
  it('gives back what it was given, for each map', () => {
    const store = new ReplayStore(() => storage);
    const storage = fakeStorage();
    expect(store.write('a', 'one', 1)).toBe(true);
    expect(store.write('b', 'two', 2)).toBe(true);
    expect([store.read('a'), store.read('b'), store.read('c')]).toEqual(['one', 'two', null]);
    store.remove('a');
    expect(store.read('a')).toBeNull();
  });

  it.each(['', '{', '[]', '{"savedAt":1}', '{"savedAt":"1","data":"x"}', '{"savedAt":1,"data":7}'])('reads %j as nothing', (raw) => {
    const storage = fakeStorage();
    storage.entries.set(`${REPLAY_KEY_PREFIX}a`, raw);
    expect(new ReplayStore(() => storage).read('a')).toBeNull();
  });

  it('drops the oldest runs when the storage is full, and nothing that is not a run', () => {
    const storage = fakeStorage(1000);
    storage.entries.set('settings', 'x'.repeat(100));
    const store = new ReplayStore(() => storage);
    store.write('new', 'x'.repeat(300), 20);
    store.write('old', 'x'.repeat(300), 10);
    expect(store.write('now', 'x'.repeat(400), 30)).toBe(true);
    expect([store.read('old'), store.read('new') === null, storage.entries.has('settings')]).toEqual([null, false, true]);
    expect(store.write('huge', 'x'.repeat(2000), 40)).toBe(false);
    expect([store.read('new')?.length, store.read('now')?.length, storage.entries.has('settings')]).toEqual([300, 400, true]);
  });

  it('keeps all runs together under the limit', () => {
    const storage = fakeStorage();
    const store = new ReplayStore(() => storage);
    for (let index = 0; index < 12; index++) expect(store.write(`${index}`, 'x'.repeat(200_000), index)).toBe(true);
    const used = [...storage.entries.values()].reduce((sum, { length }) => sum + length, 0);
    expect(used).toBeLessThanOrEqual(REPLAYS_MAX_TEXT);
    expect([store.read('0'), store.read('11')?.length]).toEqual([null, 200_000]);
  });

  it('says no and goes on when storage is blocked', () => {
    const store = new ReplayStore(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    expect([store.read('a'), store.write('a', 'x', 1)]).toEqual([null, false]);
    expect(() => store.remove('a')).not.toThrow();
  });
});
