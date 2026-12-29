import { describe, expect, it } from 'vitest';
import { buildRoom } from '../map/map';
import { mapHash } from '../map-file/map-hash';
import type { BuiltRoom } from '../map/map.types';
import { LiveRun } from '../replay/live-run';
import { encodeReplay } from '../replay/replay-codec';
import type { Replay } from '../replay/replay.types';
import { KZ_MOVEMENT } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { ReplayStore } from '../storage/replay-store';
import { PLAIN_ROOM } from '../testing/fixtures';
import { MemoryStorage } from '../testing/memory-storage';
import { RunShelf, fastestOf } from './run-shelf';

/** A few steps from the start to the finish. */
const SHORT: RoomDefinition = {
  ...PLAIN_ROOM,
  id: 'short',
  score: 'time',
  build: (builder) => {
    PLAIN_ROOM.build(builder);
    builder.zone('start', [-100, 0, -100], [100, 100, 100]);
    builder.zone('finish', [-100, 0, -500], [100, 100, -400]);
  },
};

/** `walks` is for how many ticks it is slow. */
function run(room: BuiltRoom, hash: string, { walks = 0, own = false, teleports = false } = {}): Replay {
  const replays: Replay[] = [];
  const live = new LiveRun({
    map: { rooms: [room] },
    hands: { sensitivity: 1 },
    hashOf: () => hash,
    events: { onReplay: (replay) => replays.push(replay) },
  });
  if (own) live.setMovement(KZ_MOVEMENT);
  const { input } = live.sandbox.player;
  for (let tick = 0; tick < 1000 && replays.length === 0; tick++) {
    Object.assign(input, { forward: true, walk: tick < walks });
    if (teleports && tick === 100) live.setCheckpoint();
    if (teleports && tick === 120) live.teleport();
    live.tick();
  }
  const [replay] = replays;
  if (replay === undefined) throw new Error('Never finished.');
  return replay;
}

describe('RunShelf', () => {
  it('keeps the fastest run beyond the page, and the last one until then', async () => {
    const place = new MemoryStorage();
    const { entries } = place;
    const store = new ReplayStore(() => place);
    const room = buildRoom(SHORT);
    const hash = mapHash(room);
    const shelf = new RunShelf(store);
    const slow = run(room, hash, { walks: Infinity });
    const fast = run(room, hash);
    expect(await shelf.keep(room, slow)).toMatchObject({ run: { replay: slow }, isStored: true });
    expect(shelf.of(hash).pro?.replay).toBe(slow);
    await shelf.keep(room, fast);
    await shelf.keep(room, slow);
    expect(shelf.of(hash).pro?.replay).toBe(fast);
    expect(shelf.of(hash).last?.replay).toBe(slow);
    await shelf.keep(room, run(room, hash, { own: true }));
    expect(shelf.of(hash).pro?.replay).toBe(fast);

    const later = new RunShelf(store);
    await later.load(room, hash);
    expect(later.of(hash)).toMatchObject({ pro: { replay: fast }, last: null });

    // Someone changed what was stored.
    const [key = ''] = entries.keys();
    entries.set(key, JSON.stringify({ savedAt: 1, data: 'AAAAAAAAAAAA' }));
    const broken = new RunShelf(store);
    await broken.load(room, hash);
    expect(broken.of(hash).pro).toBeNull();
    expect(entries.size).toBe(0);
  });

  it('never puts a slower run over a better one from another tab', async () => {
    const place = new MemoryStorage();
    const store = new ReplayStore(() => place);
    const room = buildRoom(SHORT);
    const hash = mapHash(room);
    const slow = run(room, hash, { walks: Infinity });
    const better = run(room, hash, { walks: 100 });
    const fast = run(room, hash);
    const [one, other] = [new RunShelf(store), new RunShelf(store)];
    await other.keep(room, slow);
    await one.keep(room, fast);
    await other.keep(room, better);
    expect(other.of(hash).pro?.replay).toEqual(fast);
    expect(other.of(hash).last?.replay).toBe(better);
    const later = new RunShelf(store);
    await later.load(room, hash);
    expect(later.of(hash).pro?.replay).toEqual(fast);
  });

  it('has a best run with teleports and one without', async () => {
    const place = new MemoryStorage();
    const store = new ReplayStore(() => place);
    const room = buildRoom({ ...SHORT, checkpoints: true });
    const hash = mapHash(room);
    const shelf = new RunShelf(store);
    const [tp, pro] = [run(room, hash, { teleports: true }), run(room, hash, { walks: Infinity })];
    await shelf.keep(room, tp);
    await shelf.keep(room, pro);
    expect(shelf.of(hash)).toMatchObject({ pro: { replay: pro }, tp: { replay: tp } });
    expect(fastestOf(shelf.of(hash))?.replay).toBe(tp);
    const later = new RunShelf(store);
    await later.load(room, hash);
    expect(later.of(hash)).toMatchObject({ pro: { replay: pro }, tp: { replay: tp } });
  });

  it('puts a run with teleports from before 0.5.0 where it belongs now', async () => {
    const place = new MemoryStorage();
    const store = new ReplayStore(() => place);
    const room = buildRoom({ ...SHORT, checkpoints: true });
    const hash = mapHash(room);
    const tp = run(room, hash, { teleports: true });
    store.write(hash, await encodeReplay(tp), 1);
    for (let page = 0; page < 2; page++) {
      const shelf = new RunShelf(store);
      await shelf.load(room, hash);
      expect(shelf.of(hash)).toMatchObject({ pro: null, tp: { replay: tp } });
    }
    expect(store.read(hash)).toBeNull();
  });

  it('throws a run away that was played at another tick rate', async () => {
    const place = new MemoryStorage();
    const store = new ReplayStore(() => place);
    const room = buildRoom(SHORT);
    const hash = mapHash(room);
    // The same map as a player with 64 ticks had it. The hash is the one of the usual rate.
    const old = run(buildRoom({ ...SHORT, tickRate: 64 }), hash);
    expect(old.header.tickRate).toBe(64);
    store.write(hash, await encodeReplay(old), 1);
    const shelf = new RunShelf(store);
    await shelf.load(room, hash);
    expect(shelf.of(hash).pro).toBeNull();
    expect(place.entries.size).toBe(0);
  });

  it('loses nothing when a page of 0.4.0 writes a run into the old place', async () => {
    const place = new MemoryStorage();
    const store = new ReplayStore(() => place);
    const room = buildRoom({ ...SHORT, checkpoints: true });
    const hash = mapHash(room);
    const shelf = new RunShelf(store);
    const pro = run(room, hash, { walks: 100 });
    await shelf.keep(room, pro);
    // One with teleports that is faster, and then one with 64 ticks.
    const tp = run(room, hash, { teleports: true });
    store.write(hash, await encodeReplay(tp), 1);
    await shelf.keep(room, run(room, hash, { walks: Infinity }));
    store.write(hash, await encodeReplay(run(buildRoom({ ...SHORT, tickRate: 64 }), hash)), 1);
    await shelf.keep(room, run(room, hash, { walks: Infinity }));
    const later = new RunShelf(store);
    await later.load(room, hash);
    expect(later.of(hash)).toMatchObject({ pro: { replay: pro }, tp: { replay: tp } });
    expect(place.entries.size).toBe(2);
  });
});
