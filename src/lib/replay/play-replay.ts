import type { BuiltRoom } from '../map/map.types';
import { PHYSICS_VERSION, REPLAY_LIMITS } from './replay.config';
import { ReplayError } from './replay-error';
import { ReplayPlayer } from './replay-player';
import type { PlayOptions, PlayResult, Replay } from './replay.types';
import { RunChecksum } from './run-checksum';

/** Throws unless the replay belongs to exactly this map and this physics. */
export function checkBelongs({ header }: Replay, hash: string): void {
  if (header.hash !== hash) throw new ReplayError('other-map');
  if (header.physics !== PHYSICS_VERSION) throw new ReplayError('other-physics');
}

/**
 * Plays a replay to its finish or its end and says what came of it. This is how
 * a run is checked: the inputs lead to the finish by the rules, in so many
 * ticks. It does not prove that a person played them.
 */
export function playReplay(room: BuiltRoom, replay: Replay, { hash, maxTicks = REPLAY_LIMITS.ticks }: PlayOptions): PlayResult {
  checkBelongs(replay, hash);
  const { tickRate } = replay.header;
  let stages: number[] = [];
  const player = new ReplayPlayer(room, replay, {
    // The clock is one tick behind when this is called: it moves at the end of the tick.
    onStage: (_, seconds) => stages.push(Math.round(seconds * tickRate) + 1),
  });
  const checksum = new RunChecksum();
  const { sandbox } = player;
  while (player.ticks < maxTicks && player.step()) {
    checksum.add(sandbox.player);
    if (sandbox.run.phase === 'armed' || sandbox.run.phase === 'idle') stages = [];
  }
  const { phase, seconds, teleports, falls } = sandbox.run;
  // Both tick rates are powers of two, so adding up seconds never rounds.
  const ticks = Math.round(seconds * tickRate);
  const hasStarted = phase === 'running' || phase === 'finished';
  return {
    finished: phase === 'finished',
    ticks,
    seconds: ticks / tickRate,
    teleports,
    falls,
    stages,
    firstTickRunning: hasStarted && ticks > 0 ? player.ticks - ticks : null,
    checksum: checksum.text(),
  };
}
