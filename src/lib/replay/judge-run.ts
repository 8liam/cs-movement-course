import { UNIT_RANGE } from '../input/view-angles.config';
import type { BuiltRoom } from '../map/map.types';
import { tickRateOf } from '../room/tick-rate';
import { PHYSICS_VERSION } from '../sandbox/sandbox.config';
import { CHECKPOINT_BIT, JUDGE_MESSAGES, TELEPORT_BIT } from './replay.config';
import type { JudgeProblem } from './replay.config';
import { playReplay } from './play-replay';
import { checkReplay } from './replay-codec';
import { ReplayError } from './replay-error';
import type { JudgeOptions, Judgement, Replay } from './replay.types';

const COMMANDS = CHECKPOINT_BIT | TELEPORT_BIT;

function isWhole(replay: Replay): boolean {
  try {
    checkReplay(replay);
    return true;
  } catch (error) {
    if (error instanceof ReplayError) return false;
    throw error;
  }
}

/** Everything that can be said without playing it, cheapest first. */
function findProblem({ definition, zones }: BuiltRoom, replay: Replay, hash: string): JudgeProblem | null {
  const { header, keys } = replay;
  if (!isWhole(replay)) return 'broken';
  // The hash has the physics in it, so with other physics both are different, and this is the reason.
  if (header.physics !== PHYSICS_VERSION) return 'other-physics';
  if (header.hash !== hash) return 'other-map';
  if (header.movement !== undefined) return 'own-movement';
  if (header.tickRate !== tickRateOf(definition)) return 'other-ticks';
  if (header.unit < UNIT_RANGE.min || header.unit > UNIT_RANGE.max) return 'sensitivity';
  if (definition.score !== 'time' || zones.start.length === 0 || zones.finish.length === 0) return 'no-clock';
  if (definition.checkpoints !== true && keys.some((held) => (held & COMMANDS) !== 0)) return 'no-checkpoints';
  if (keys.some((held) => (held & COMMANDS) === COMMANDS)) return 'two-commands';
  return null;
}

function refuse(reason: JudgeProblem): Judgement {
  return { ok: false, reason, message: JUDGE_MESSAGES[reason] };
}

/**
 * Decides whether a run may stand on the board of this room, and with how many
 * ticks. Stricter than `playReplay`, which is for watching: it only lets through
 * what the game itself can record. It does not prove that a person played it.
 */
export function judgeRun(room: BuiltRoom, replay: Replay, { hash }: JudgeOptions): Judgement {
  const problem = findProblem(room, replay, hash);
  if (problem !== null) return refuse(problem);
  const { finished, played, ticks, teleports, falls, stages, checksum } = playReplay(room, replay, { hash });
  if (!finished) return refuse('no-finish');
  if (played < replay.header.ticks) return refuse('left-over');
  return { ok: true, ticks, tickRate: replay.header.tickRate, teleports, falls, stages, checksum };
}
