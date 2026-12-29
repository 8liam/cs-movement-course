import { describe, expect, it } from 'vitest';
import { layMap } from '../map-file/lay-map';
import { mapHash } from '../map-file/map-hash';
import type { BuiltRoom } from '../map/map.types';
import { FIXTURE_RUNS } from '../testing/fixture-runs';
import { FIXTURE_TEXTS, mustRead } from '../testing/map-files';
import { playInSlices } from './play-in-slices';
import { playReplay } from './play-replay';
import { decodeReplay } from './replay-codec';
import type { Replay } from './replay.types';

const MAP = 'surf-orbit';

async function read(): Promise<{ readonly room: BuiltRoom; readonly replay: Replay; readonly hash: string }> {
  const room = layMap(mustRead(FIXTURE_TEXTS.get(MAP) ?? ''));
  return { room, replay: await decodeReplay(FIXTURE_RUNS.get(MAP) ?? ''), hash: mapHash(room) };
}

describe('a run that is played in slices', () => {
  it('gives the same as at once, with rests in between', async () => {
    const { room, replay, hash } = await read();
    let rests = 0;
    const rest = async (): Promise<void> => {
      rests++;
    };
    const result = await playInSlices(room, replay, hash, { rest });
    expect(result).toEqual(playReplay(room, replay, { hash }));
    expect(result?.stages).toHaveLength(7);
    expect(rests).toBeGreaterThan(1);
  });

  it('stops when nobody wants it any more', async () => {
    const { room, replay, hash } = await read();
    let rests = 0;
    const rest = async (): Promise<void> => {
      rests++;
    };
    expect(await playInSlices(room, replay, hash, { rest, isWanted: () => rests < 3 })).toBeNull();
    expect(rests).toBe(3);
  });

  it('refuses a run of another map', async () => {
    const { room, replay } = await read();
    await expect(playInSlices(room, replay, 'b'.repeat(64), { rest: async () => {} })).rejects.toThrow('another version');
  });
});
