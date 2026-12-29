import type { BuiltRoom } from '../map/map.types';
import { checkBelongs, resultOf } from './play-replay';
import { SLICE_MS, SLICE_STEP } from './play-in-slices.config';
import { ReplayPlayer } from './replay-player';
import type { PlayResult, Replay } from './replay.types';
import { RunChecksum } from './run-checksum';

/** Once the next frame is on its way. A page that nobody sees has none, and there it waits. */
function afterFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
  });
}

/**
 * The same as `playReplay`, a little in each frame, so that a game beside it does not wait. Null when `isWanted`
 * says no in the meantime.
 */
export async function playInSlices(
  room: BuiltRoom,
  replay: Replay,
  hash: string,
  { isWanted = () => true, rest = afterFrame }: { readonly isWanted?: () => boolean; readonly rest?: () => Promise<void> } = {},
): Promise<PlayResult | null> {
  checkBelongs(replay, hash);
  const player = new ReplayPlayer(room, replay);
  const checksum = new RunChecksum();
  while (!player.isOver) {
    // oxlint-disable-next-line no-await-in-loop
    await rest();
    if (!isWanted()) return null;
    const until = performance.now() + SLICE_MS;
    do {
      for (let count = 0; count < SLICE_STEP && player.step(); count++) checksum.add(player.sandbox.player);
    } while (!player.isOver && performance.now() < until);
  }
  return resultOf(player, checksum);
}
