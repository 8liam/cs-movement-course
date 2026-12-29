import type { BuiltRoom } from '../map/map.types';
import { PHYSICS_VERSION } from '../sandbox/sandbox.config';
import { REPLAY_LIMITS } from './replay.config';
import { ReplayError } from './replay-error';
import { ReplayPlayer } from './replay-player';
import type { PlayOptions, PlayResult, Replay } from './replay.types';
import { RunChecksum } from './run-checksum';

/** Throws unless the replay belongs to exactly this map and this physics. */
export function checkBelongs({ header }: Replay, hash: string): void {
  // The hash has the physics in it, so with other physics both are different, and this is the reason.
  if (header.physics !== PHYSICS_VERSION) throw new ReplayError('other-physics');
  if (header.hash !== hash) throw new ReplayError('other-map');
}

/** What came of a replay that was played to its finish or its end. */
export function resultOf({ sandbox, ticks: played }: ReplayPlayer, checksum: RunChecksum): PlayResult {
  const { phase, ticks, teleports, falls, splits } = sandbox.run;
  return {
    finished: phase === 'finished',
    played,
    ticks,
    seconds: sandbox.seconds,
    teleports,
    falls,
    stages: splits,
    // Every tick since then is on the clock.
    firstTickRunning: ticks > 0 ? played - ticks : null,
    checksum: checksum.text(),
  };
}

/**
 * Plays a replay to its finish or its end and says what came of it. This is how
 * a run is checked: the inputs lead to the finish by the rules, in so many
 * ticks. It does not prove that a person played them.
 */
export function playReplay(room: BuiltRoom, replay: Replay, { hash, maxTicks = REPLAY_LIMITS.ticks }: PlayOptions): PlayResult {
  checkBelongs(replay, hash);
  const player = new ReplayPlayer(room, replay);
  const checksum = new RunChecksum();
  while (player.ticks < maxTicks && player.step()) checksum.add(player.sandbox.player);
  return resultOf(player, checksum);
}
