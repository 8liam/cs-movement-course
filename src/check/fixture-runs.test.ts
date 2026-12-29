import { describe, expect, it } from 'vitest';
import { handOf } from './hand/hand-limits';
import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import { FIXTURE_RUNS } from '../lib/testing/fixture-runs';
import { FIXTURE_TEXTS, mustRead } from '../lib/testing/map-files';
import { judgeRun } from '../lib/replay/judge-run';
import { decodeReplay } from '../lib/replay/replay-codec';

/** Ticks and checksum of each run. When one of these changes, the game plays old runs in another way. */
const PLAYED: Readonly<Record<string, readonly [ticks: number, checksum: string]>> = {
  bhop: [1529, 'a6aa5845'],
  'bhop-beams': [4334, 'a7242f33'],
  'bhop-lifts': [3001, '51ca0074'],
  'bhop-shards': [5193, '633a0f13'],
  kz: [2234, '2fe629f9'],
  'kz-hard': [2767, '7c3167a3'],
  'kz-spire': [1324, 'c5aee592'],
  'kz-wells': [3645, '0c0c9514'],
  surf: [2040, '91c587ff'],
  'surf-canal': [4540, '906b17a5'],
  'surf-hard': [10978, '4ac99b7e'],
  'surf-needle': [6511, 'd35f1ada'],
  'surf-orbit': [13990, '30bf2df3'],
};

describe('the runs in fixtures/runs', () => {
  it('are there for the maps that have one', () => {
    expect([...FIXTURE_RUNS.keys()].toSorted()).toEqual(Object.keys(PLAYED).toSorted());
  });

  it.each([...FIXTURE_RUNS])('finish as they did when they were found, with a hand of a person: %s', async (id, text) => {
    const room = layMap(mustRead(FIXTURE_TEXTS.get(id) ?? ''), id);
    const replay = await decodeReplay(text);
    expect(replay.header.map).toBe(id);
    const judgement = judgeRun(room, replay, { hash: mapHash(room) });
    expect(judgement.ok ? [judgement.ticks, judgement.checksum, judgement.falls] : judgement.message).toEqual([...(PLAYED[id] ?? []), 0]);
    expect(handOf(room, replay).isHuman).toBe(true);
  });
});
