import { expect, it } from 'vitest';
import { RunShelf } from '../lib/game/run-shelf';
import { emptyMap } from '../lib/map-file/empty-map';
import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import { ReplayStore } from '../lib/storage/replay-store';
import type { ReplayStorage } from '../lib/storage/replay-store';
import { hopping, recordRun } from '../lib/testing/scripted-run';
import { EditorRuns } from './player-runs';

function pocket(): ReplayStorage {
  const kept = new Map<string, string>();
  return {
    get length() {
      return kept.size;
    },
    key: (index) => [...kept.keys()][index] ?? null,
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
}

it('shares the runs of a map with the game', async () => {
  const room = layMap(emptyMap('bhop'));
  const hash = mapHash(room);
  const storage = pocket();
  const runs = (): EditorRuns => new EditorRuns(new RunShelf(new ReplayStore(() => storage)));
  const editor = runs();
  expect(await editor.load(room, hash)).toBeNull();
  const replay = recordRun(room, hopping());
  await editor.keep(room, replay);
  const run = await editor.load(room, hash);
  expect(run?.seconds).toBeGreaterThan(0);
  // Another page of the same browser.
  expect(await runs().load(room, hash)).toEqual(run);
  const other = new RunShelf(new ReplayStore(() => storage));
  await other.load(room, hash);
  expect(other.of(hash).best?.text).toBe(run?.text);
});
