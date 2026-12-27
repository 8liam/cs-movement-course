import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRoom } from '../map/map';
import type { BuiltRoom } from '../map/map.types';
import { LiveRun } from '../replay/live-run';
import type { Replay } from '../replay/replay.types';
import { KZ_MOVEMENT } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { RULES_VERSION } from '../sandbox/sandbox.config';
import { ReplayStore } from '../storage/replay-store';
import { PLAIN_ROOM } from '../testing/fixtures';
import { roomHash } from './room-hash';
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

function run(room: BuiltRoom, hash: string, { slow = false, own = false } = {}): Replay {
  const replays: Replay[] = [];
  const live = new LiveRun({
    map: { rooms: [room] },
    hands: { sensitivity: 1, tickRate: 64 },
    hashOf: () => hash,
    events: { onReplay: (replay) => replays.push(replay) },
  });
  if (own) live.setMovement(KZ_MOVEMENT);
  Object.assign(live.sandbox.player.input, { forward: true, walk: slow });
  for (let tick = 0; tick < 1000 && replays.length === 0; tick++) live.tick();
  const [replay] = replays;
  if (replay === undefined) throw new Error('Never finished.');
  return replay;
}

describe('RunShelf', () => {
  afterEach(() => {
    vi.doUnmock('../sandbox/sandbox.config');
    vi.resetModules();
  });

  it('keeps the fastest run beyond the page, and the last one until then', async () => {
    const entries = new Map<string, string>();
    const store = new ReplayStore(() => ({
      length: entries.size,
      key: (index) => [...entries.keys()][index] ?? null,
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => void entries.set(key, value),
      removeItem: (key) => void entries.delete(key),
    }));
    const room = buildRoom(SHORT);
    const hash = await roomHash(room);
    const shelf = new RunShelf(store);
    const slow = run(room, hash, { slow: true });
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

  it('has another hash for another map, and the same for the same one built again', async () => {
    const hash = await roomHash(buildRoom(SHORT));
    expect(await roomHash(buildRoom({ ...SHORT, title: 'Other' }))).toBe(hash);
    expect(await roomHash(buildRoom({ ...SHORT, killY: -300 }))).not.toBe(hash);
  });

  it('has another hash under other rules', async () => {
    const room = buildRoom(SHORT);
    vi.resetModules();
    vi.doMock('../sandbox/sandbox.config', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../sandbox/sandbox.config')>()),
      RULES_VERSION: RULES_VERSION + 1,
    }));
    const { roomHash: underOtherRules } = await import('./room-hash');
    expect(await underOtherRules(room)).not.toBe(await roomHash(room));
  });
});
