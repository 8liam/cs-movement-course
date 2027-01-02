import { describe, expect, it } from 'vitest';
import { layMap } from '../map-file/lay-map';
import type { MapPart } from '../map-file/map-file.types';
import { mapHash } from '../map-file/map-hash';
import type { BuiltRoom } from '../map/map.types';
import { TICK_RATES } from '../room/room.config';
import type { TickRate } from '../room/room.types';
import { seededRandom } from '../testing/fuzz';
import { booster, moverMap, platform } from '../testing/mover-rooms';
import { judgeRun } from './judge-run';
import { LiveRun } from './live-run';
import { decodeReplay, encodeReplay } from './replay-codec';
import { ReplayPlayer } from './replay-player';
import type { Replay } from './replay.types';

/** All over the way to the finish, so that nobody gets there without them. */
const PARTS: readonly MapPart[] = [
  platform({ min: [-600, 0, -500], max: [600, 40, -300], travel: [0, 200, 0], seconds: 1.5, wait: 0.5 }),
  { ...platform({ min: [-900, 0, -900], max: [-300, 30, -650], travel: [900, 0, 0], seconds: 2, offset: 0.7, yaw: 8 }), id: 'side' },
  { ...platform({ min: [-700, 90, -1300], max: [700, 100, -1000], travel: [0, -20, -250], seconds: 1.1 }), id: 'lid' },
  booster({ min: [-2000, 0, -1500], max: [2000, 8, -1400], pitch: 50, speed: 500 }),
  { ...booster({ min: [-2000, 0, -280], max: [2000, 60, -240], pitch: 0, speed: 600 }), id: 'push' },
];
const MOST_SECONDS = 300;
/** Enough for a few rides and teleports at every tick rate. */
const SEEDS = 24;

interface Played {
  readonly replay: Replay;
  readonly path: readonly (readonly number[])[];
  readonly teleports: number;
  readonly rides: number;
}

const placeOf = ({ sandbox: { player: { origin, velocity, onGround } } }: Pick<LiveRun, 'sandbox'>): number[] => [origin.x, origin.y, origin.z, velocity.x, velocity.y, velocity.z, Number(onGround)];

/** Restless hands that mostly go ahead, and press the keys for checkpoints too. */
function play(room: BuiltRoom, rate: TickRate, seed: number): Played {
  const random = seededRandom(seed);
  let path: number[][] = [];
  let isFresh = false;
  const replays: Replay[] = [];
  const live = new LiveRun({
    map: { rooms: [room] },
    hands: { sensitivity: 1.3 },
    hashOf: mapHash,
    events: { onReplay: (replay) => replays.push(replay), onPlace: ({ isSpawn }) => (isFresh ||= isSpawn) },
  });
  isFresh = false;
  let rides = 0;
  for (let tick = 0; tick < MOST_SECONDS * rate && replays.length === 0; tick++) {
    const { player } = live.sandbox;
    if (tick % 12 === 0) {
      Object.assign(player.input, { forward: random() < 0.9, left: random() < 0.3, right: random() < 0.3, jump: random() < 0.4, duck: random() < 0.15 });
      if (random() < 0.05) live.setCheckpoint();
      if (random() < 0.03) live.teleport();
    }
    live.turn(Math.round((random() - 0.5) * 60 - player.yaw), Math.round((random() - 0.5) * 20 - player.pitch));
    const { x, y, z } = player.origin;
    live.tick();
    // Somewhere else, all but without speed: a platform took them along.
    if (player.onGround && player.horizontalSpeed < 1 && Math.hypot(player.origin.x - x, player.origin.y - y, player.origin.z - z) > 0.2) rides++;
    path.push(placeOf(live));
    // The tick that puts the player on the spawn belongs to the run before.
    if (isFresh) path = [];
    isFresh = false;
  }
  const [replay] = replays;
  if (replay === undefined) throw new Error(`Seed ${seed} never finished. It got to ${placeOf(live).join(' ')}.`);
  return { replay, path, teleports: live.sandbox.run.teleports, rides };
}

describe.each(TICK_RATES)('a run over platforms and boosters at %i ticks', (rate) => {
  it('plays back to exactly the same, and the judge says the same', async () => {
    const map = { ...moverMap(PARTS, { movement: 'kz', mode: 'kz' }), tickRate: rate } as const;
    let [teleports, rides] = [0, 0];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const played = play(layMap(map), rate, seed);
      const replay = await decodeReplay(await encodeReplay(played.replay));
      // A room that was built again, with no trace of the one before.
      const room = layMap(map);
      const again = new ReplayPlayer(room, replay);
      const path: number[][] = [];
      while (again.step()) path.push(placeOf(again));
      expect(path.length).toBe(played.path.length);
      expect(path.findIndex((place, tick) => place.some((value, index) => value !== played.path[tick]?.[index]))).toBe(-1);
      expect(judgeRun(room, replay, { hash: mapHash(room) })).toMatchObject({ ok: true, teleports: played.teleports });
      teleports += played.teleports;
      rides += played.rides;
    }
    expect(teleports).toBeGreaterThan(0);
    expect(rides).toBeGreaterThan(5);
  });
});
