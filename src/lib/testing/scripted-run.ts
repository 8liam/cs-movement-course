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

/** Up the steps of `emptyMap('kz')`, with a checkpoint and a teleport on the first of them or without. */
export function stepping(withTeleport: boolean): Act {
  let done = 0;
  return (live) => {
    const { origin: { z }, onGround, input } = live.sandbox.player;
    input.forward = true;
    input.jump = onGround && ((z < -100 && z > -190) || z < -300);
    if (!withTeleport || !onGround || z > -210) return;
    if (done === 0) live.setCheckpoint();
    else if (done === 1) live.teleport();
    done++;
  };
}

/** Plays a map from its spawn until it is finished. The hash is made from the map, as the game does it. */
export function recordRun(room: BuiltRoom, act: Act): Replay {
  const replays: Replay[] = [];
  const live = new LiveRun({
    map: { rooms: [room] },
    hands: { sensitivity: 1 },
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

export async function runText(map: MapFile, act: Act = hopping()): Promise<string> {
  return encodeReplay(recordRun(layMap(map), act));
}
