import { describe, expect, it } from 'vitest';
import { buildRoom } from '../map/map';
import { mapHash } from '../map-file/map-hash';
import type { BuiltRoom } from '../map/map.types';
import { LiveRun } from '../replay/live-run';
import type { Replay } from '../replay/replay.types';
import { KZ_MOVEMENT } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { ReplayStore } from '../storage/replay-store';
import { PLAIN_ROOM } from '../testing/fixtures';
import { MemoryStorage } from '../testing/memory-storage';
import { RunShelf } from './run-shelf';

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
function run(room: BuiltRoom, hash: string, { walks = 0, own = false } = {}): Replay {
  const replays: Replay[] = [];
  const live = new LiveRun({
    map: { rooms: [room] },
    hands: { sensitivity: 1, tickRate: 64 },
    hashOf: () => hash,
    events: { onReplay: (replay) => replays.push(replay) },
  });
  if (own) live.setMovement(KZ_MOVEMENT);
  const { input } = live.sandbox.player;
  for (let tick = 0; tick < 1000 && replays.length === 0; tick++) {
    Object.assign(input, { forward: true, walk: tick < walks });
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
    expect(await shelf.keep(room, slow)).toEqual({ isStored: true });
    expect(shelf.of(hash).best?.replay).toBe(slow);
    await shelf.keep(room, fast);
    await shelf.keep(room, slow);
    expect(shelf.of(hash).best?.replay).toBe(fast);
    expect(shelf.of(hash).last?.replay).toBe(slow);
    await shelf.keep(room, run(room, hash, { own: true }));
    expect(shelf.of(hash).best?.replay).toBe(fast);

    const later = new RunShelf(store);
    await later.load(room, hash);
    expect(later.of(hash)).toMatchObject({ best: { replay: fast }, last: null });

    // Someone changed what was stored.
    const [key = ''] = entries.keys();
    entries.set(key, JSON.stringify({ savedAt: 1, data: 'AAAAAAAAAAAA' }));
    const broken = new RunShelf(store);
    await broken.load(room, hash);
    expect(broken.of(hash).best).toBeNull();
    expect(entries.size).toBe(0);
  });

  it('never puts a slower run over a better one from another tab', async () => {
    const place = new MemoryStorage();
    const store = new ReplayStore(() => place);
    const room = buildRoom(SHORT);
    const hash = mapHash(room);
    const slow = run(room, hash, { walks: Infinity });
    const better = run(room, hash, { walks: 50 });
    const fast = run(room, hash);
    const [one, other] = [new RunShelf(store), new RunShelf(store)];
    await other.keep(room, slow);
    await one.keep(room, fast);
    await other.keep(room, better);
    expect(other.of(hash).best?.replay).toEqual(fast);
    expect(other.of(hash).last?.replay).toBe(better);
    const later = new RunShelf(store);
    await later.load(room, hash);
    expect(later.of(hash).best?.replay).toEqual(fast);
  });
});
