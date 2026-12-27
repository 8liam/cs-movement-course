import type { BuiltRoom } from '../lib/map/map.types';
import { judgeRun } from '../lib/replay/judge-run';
import { LiveRun } from '../lib/replay/live-run';
import { decodeReplay, encodeReplay } from '../lib/replay/replay-codec';
import { ReplayError } from '../lib/replay/replay-error';
import { KEY_BITS } from '../lib/replay/replay.config';
import type { Replay } from '../lib/replay/replay.types';
import type { Proof } from './check.types';
import { CHECK_TEXT } from './check.config';
import { handOf } from './hand/hand-limits';
import type { Lab } from './search/lab';
import { routeAlong } from './search/route';
import type { Tick } from './search/simulator';
import type { RouteResult } from './threads/messages.schema';

const KEYS = ['forward', 'back', 'left', 'right', 'jump', 'duck', 'walk'] as const satisfies readonly (keyof typeof KEY_BITS)[];

/** Plays keys and turns in a new game, the way a person plays it, and gives the run that the game recorded. */
function record(room: BuiltRoom, hash: string, tickRate: 64 | 128, ticks: readonly Tick[]): Replay | null {
  let replay: Replay | null = null;
  const live = new LiveRun({ map: { rooms: [room] }, hands: { sensitivity: 1, tickRate }, hashOf: () => hash, events: { onReplay: (run) => (replay = run) } });
  const { input } = live.sandbox.player;
  for (const { keys, yaw, pitch } of ticks) {
    for (const key of KEYS) input[key] = (keys & KEY_BITS[key]) !== 0;
    live.turn(yaw, pitch);
    live.tick();
    if (replay !== null) break;
  }
  return replay;
}

/** A run counts when the judge takes what comes out of its text, and when a hand could have made it, without a trip to a checkpoint. */
async function judge(room: BuiltRoom, hash: string, text: string): Promise<{ readonly run: Replay; readonly proof: Proof | null } | { readonly problem: string }> {
  const run = await decodeReplay(text);
  const judgement = judgeRun(room, run, { hash });
  if (!judgement.ok) return { problem: judgement.message };
  return { run, proof: judgement.teleports === 0 && handOf(room, run).isHuman ? { replay: text, ticks: judgement.ticks } : null };
}

/** The proof in what a search found, or null when it does not hold. */
export async function proofOf(room: BuiltRoom, hash: string, tickRate: 64 | 128, ticks: readonly Tick[]): Promise<Proof | null> {
  const replay = record(room, hash, tickRate, ticks);
  if (replay === null) return null;
  const judged = await judge(room, hash, await encodeReplay(replay));
  return 'problem' in judged ? null : judged.proof;
}

/** Reads a run that someone gave, and finds out where it went. */
export async function readRun(lab: Lab, hash: string, text: string): Promise<RouteResult> {
  try {
    const judged = await judge(lab.simulator.room, hash, text);
    if ('problem' in judged) return { problem: CHECK_TEXT.badRun(judged.problem) };
    return { proof: judged.proof, route: routeAlong(lab, judged.run) };
  } catch (error) {
    if (error instanceof ReplayError) return { problem: CHECK_TEXT.badRun(error.message) };
    throw error;
  }
}
