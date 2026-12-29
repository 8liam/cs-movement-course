import { beforeAll, describe, expect, it } from 'vitest';
import type { BuiltRoom } from '../map/map.types';
import { emptyMap } from '../map-file/empty-map';
import { layMap } from '../map-file/lay-map';
import { mapHash } from '../map-file/map-hash';
import { playReplay } from '../replay/play-replay';
import { decodeReplay } from '../replay/replay-codec';
import type { Replay } from '../replay/replay.types';
import { FIXTURE_RUNS } from '../testing/fixture-runs';
import { seededRandom } from '../testing/fuzz';
import { FIXTURE_TEXTS, mustRead } from '../testing/map-files';
import { runText, stepping } from '../testing/scripted-run';
import { RunTrack } from './run-track';
import { SNAPSHOT_TICKS } from './viewer.config';

/** The room, the keys and the notes of the physics are no state. */
const LEFT_OUT = new Set(['world', 'map', 'currentRoom', 'replay', 'tickHistory', 'events']);

/** Every number in the player and around it, as text. Not made with a snapshot, because that is what is tested. */
function stateOf(track: RunTrack): string {
  return JSON.stringify(track['player'], (key, value: unknown) => {
    if (LEFT_OUT.has(key)) return undefined;
    return value instanceof Float64Array ? [...value] : value;
  });
}

async function fixture(id: string): Promise<{ readonly room: BuiltRoom; readonly replay: Replay }> {
  return { room: layMap(mustRead(FIXTURE_TEXTS.get(id) ?? ''), id), replay: await decodeReplay(FIXTURE_RUNS.get(id) ?? '') };
}

function readyTrack(room: BuiltRoom, replay: Replay): RunTrack {
  const track = new RunTrack(room, replay);
  expect(track.prepare(Infinity)).toBe(true);
  return track;
}

/** Ticks to jump to: around the snapshots, both ends, and anywhere. */
function spots(end: number, seed: number): number[] {
  const random = seededRandom(seed);
  const near = [1, SNAPSHOT_TICKS - 1, SNAPSHOT_TICKS, SNAPSHOT_TICKS + 1, end - 1, end, 0];
  return [...near, ...Array.from({ length: 30 }, () => Math.floor(random() * (end + 1)))].filter((tick) => tick <= end);
}

function expectJumpsLikePlaying(room: BuiltRoom, replay: Replay): void {
  const wanted = spots(replay.header.ticks, 7);
  const played = new RunTrack(room, replay);
  const states = new Map([[0, stateOf(played)]]);
  while (!played.prepare(1)) if (wanted.includes(played.tick)) states.set(played.tick, stateOf(played));
  const track = readyTrack(room, replay);
  for (const tick of wanted) {
    track.seek(tick);
    expect(track.tick).toBe(tick);
    // The very last one is over once the track is ready, and has to be the same all the same.
    if (states.has(tick)) expect(stateOf(track) === states.get(tick), `tick ${tick}`).toBe(true);
  }
  expect(states.size).toBeGreaterThan(20);
}

describe('RunTrack', () => {
  it.each(['bhop', 'surf-canal', 'kz-wells', 'bhop-lifts'])('gives the same state after a jump as after playing up to there: %s', async (id) => {
    const { room, replay } = await fixture(id);
    expectJumpsLikePlaying(room, replay);
  });

  it('keeps what a platform does, and never the walls around it', async () => {
    const { room, replay } = await fixture('bhop-lifts');
    const held = readyTrack(room, replay)['snapshots'][1];
    const parts = new Set<unknown>([room.world.solids, ...room.world.solids, ...room.platforms, ...room.boosters]);
    expect(held?.['kept'].filter(({ target }) => parts.has(target))).toEqual([]);
    expect(held?.size).toBeLessThan(200);
  });

  describe('with a teleport to a checkpoint', () => {
    const map = emptyMap('kz');
    const room = layMap(map, 'steps');
    let replay: Replay;
    beforeAll(async () => {
      replay = await decodeReplay(await runText(map, stepping(true)));
    });

    it('gives the same state after a jump back over it', () => {
      expect(readyTrack(room, replay).result?.teleports).toBe(1);
      expectJumpsLikePlaying(room, replay);
    });

    it('goes on to the same finish from anywhere', () => {
      const track = readyTrack(room, replay);
      const { finished, ticks, teleports } = playReplay(room, replay, { hash: mapHash(room) });
      expect(track.result).toMatchObject({ finished, ticks, teleports });
      for (const tick of spots(track.end, 3)) {
        track.seek(tick);
        while (track.step());
        expect(track.tick).toBe(track.end);
        expect(track.sandbox.run).toMatchObject({ phase: 'finished', ticks, teleports });
      }
    });
  });

  it('is ready a part at a time, and begins a moment before the clock', async () => {
    const { room, replay } = await fixture('surf');
    const track = new RunTrack(room, replay);
    expect(track.prepare(100)).toBe(false);
    expect(track.readiness).toBeCloseTo(100 / replay.header.ticks);
    while (!track.prepare(500));
    expect(track.readiness).toBe(1);
    expect(track.tick).toBe(track.from);
    expect(track.sandbox.run.ticks).toBe(0);
    expect(track.end - (track.result?.ticks ?? 0) - track.from).toBeLessThanOrEqual(replay.header.tickRate);
  });

  it('tells of a stage only while it plays, and not for a jump', async () => {
    const { room, replay } = await fixture('surf-canal');
    const told: number[] = [];
    const track = new RunTrack(room, replay, { onStage: (stage) => told.push(stage) });
    track.prepare(Infinity);
    track.seek(track.end);
    expect(told).toEqual([]);
    expect(track.stages).toHaveLength(room.stages.length);
    const [first = 0] = track.stages;
    track.seek(first - 1);
    expect(track.sandbox.run.stage).toBe(0);
    track.step();
    expect(track.sandbox.run.stage).toBe(1);
    expect(told).toEqual([1]);
  });

  it('stays inside of the run', async () => {
    const { room, replay } = await fixture('bhop');
    const track = readyTrack(room, replay);
    track.seek(1e9);
    expect(track.tick).toBe(track.end);
    expect(track.step()).toBe(false);
    track.seek(-5);
    expect(track.tick).toBe(0);
  });
});
