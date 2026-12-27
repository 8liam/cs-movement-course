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
  bhop: [712, '49784cc4'],
  'bhop-beams': [1823, 'a397eb97'],
  'bhop-shards': [2513, 'd831a9d6'],
  kz: [1289, 'eb73dd3a'],
  'kz-hard': [1925, '0716fedf'],
  'kz-spire': [616, '8f165d45'],
  'kz-wells': [1865, 'a03f0509'],
  surf: [1348, '75ff8bfc'],
  'surf-canal': [2942, '603018c2'],
  'surf-hard': [4875, '35970ebc'],
  'surf-needle': [3458, '5ebb3671'],
  'surf-orbit': [6708, '485103dd'],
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
