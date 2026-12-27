import { layMap } from '../map-file/lay-map';
import type { MapFile } from '../map-file/map-file.types';
import { mapHash } from '../map-file/map-hash';
import type { BuiltRoom } from '../map/map.types';
import { LiveRun } from '../replay/live-run';
import { encodeReplay } from '../replay/replay-codec';
import type { Replay } from '../replay/replay.types';

const MOST_TICKS = 8000;
/** Close to the end of the first floor of `emptyMap('bhop')`. */
const FIRST_JUMP = -120;

/** What a hand does before each tick. */
export type Act = (live: LiveRun, tick: number) => void;

/** Where the second jump of a run with a rest begins. */
const SECOND_JUMP = -355;

/**
 * Holds W, and Space from the edge of the first floor on. `wait` is ticks before the first step, which makes
 * another run of the same length. `rest` is ticks without a key on the first block, which makes a slower one.
 */
export function hopping({ wait = 0, rest = 0 } = {}): Act {
  let rested = 0;
  return ({ sandbox: { player } }, tick) => {
    const isOnBlock = player.onGround && player.origin.z < -240;
    const isResting = isOnBlock && rested < rest;
    if (isResting) rested++;
    player.input.forward = tick >= wait && !isResting;
    player.input.jump = !isResting && player.origin.z < (rest > 0 && isOnBlock ? SECOND_JUMP : FIRST_JUMP);
  };
}

/** Plays a map from its spawn until it is finished. The hash is made from the map, as the game does it. */
export function recordRun(room: BuiltRoom, act: Act, tickRate: 64 | 128 = 128): Replay {
  const replays: Replay[] = [];
  const live = new LiveRun({
    map: { rooms: [room] },
    hands: { sensitivity: 1, tickRate },
    hashOf: mapHash,
    events: { onReplay: (replay) => replays.push(replay) },
  });
  for (let tick = 0; tick < MOST_TICKS && replays.length === 0; tick++) {
    act(live, tick);
    live.tick();
  }
  const [replay] = replays;
  if (replay === undefined) throw new Error('This run never finished.');
  return replay;
}

export async function runText(map: MapFile, act: Act = hopping(), tickRate: 64 | 128 = 128): Promise<string> {
  return encodeReplay(recordRun(layMap(map), act, tickRate));
}
