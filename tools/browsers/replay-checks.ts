import { layMap, mapTickRate } from '../../src/lib/map-file/lay-map';
import type { MapFile } from '../../src/lib/map-file/map-file.types';
import { mapHash } from '../../src/lib/map-file/map-hash';
import { playReplay } from '../../src/lib/replay/play-replay';
import { decodeReplay, encodeReplay } from '../../src/lib/replay/replay-codec';
import { REPLAY_VERSION } from '../../src/lib/replay/replay.config';
import type { Replay } from '../../src/lib/replay/replay.types';
import type { TickRate } from '../../src/lib/room/room.types';
import { PHYSICS_VERSION } from '../../src/lib/sandbox/sandbox.config';
import { seededRandom } from '../../src/lib/testing/fuzz';
import { FIXTURE_TEXTS, mustRead } from '../../src/lib/testing/map-files';
import type { Checks } from './browsers.types';
import { RANDOM_PLAY, SOURCE_PLAY } from './replay-checks.config';

/** A minute of restless hands: keys that change a few times a second, and a mouse that never rests. */
function randomPlay(map: string, hash: string, tickRate: TickRate): Replay {
  const { ticks, unit, seed, changes, most, keys: allKeys } = RANDOM_PLAY;
  const random = seededRandom(seed);
  const keys = new Uint16Array(ticks);
  const yaw = new Int32Array(ticks);
  const pitch = new Int32Array(ticks);
  let held = 1;
  for (let tick = 0; tick < ticks; tick++) {
    if (random() < changes) held = Math.floor(random() * (allKeys + 1));
    keys[tick] = held;
    yaw[tick] = Math.round((random() - 0.5) * most);
    pitch[tick] = Math.round((random() - 0.5) * most);
  }
  return { header: { version: REPLAY_VERSION, map, hash, physics: PHYSICS_VERSION, tickRate, unit, ticks }, keys, yaw, pitch };
}

/** Packed, unpacked and played, so all of it has to come out the same. */
async function playedRandomly(id: string, map: MapFile): Promise<string> {
  const room = layMap(map, id);
  const hash = mapHash(room);
  const replay = await decodeReplay(await encodeReplay(randomPlay(id, hash, mapTickRate(map))));
  const { checksum, ticks, stages } = playReplay(room, replay, { hash });
  return [checksum, ticks, ...stages].join(' ');
}

const inTheirOwn = [...FIXTURE_TEXTS].map(([id, text]) => [`random play in ${id}`, () => playedRandomly(id, { ...mustRead(text), tickRate: RANDOM_PLAY.tickRate })] as const);
const inSource = SOURCE_PLAY.maps.flatMap((id) =>
  SOURCE_PLAY.tickRates.map((tickRate) => [
    `random play in ${id} with ksf at ${tickRate}`,
    () => playedRandomly(id, { ...mustRead(FIXTURE_TEXTS.get(id) ?? ''), movement: 'ksf', tickRate }),
  ] as const),
);

export const REPLAY_CHECKS: Checks = Object.fromEntries([...inTheirOwn, ...inSource]);
