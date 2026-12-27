import type { CheckAnswer, CheckOptions, CheckRequest, Checker, Proof, StageMeasure } from '../../check/check.types';
import { middleOf } from '../editor/bounds';
import type { Point } from '../geometry/geometry.types';
import { layMap } from '../map-file/lay-map';
import { mapHash } from '../map-file/map-hash';
import type { BuiltRoom } from '../map/map.types';
import { judgeRun } from '../replay/judge-run';
import { decodeReplay, encodeReplay } from '../replay/replay-codec';
import { PRETEND_MEASURES, PRETEND_STEP } from './pretend-checker.config';
import { hopping, recordRun } from './scripted-run';

function pause(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((settle, fail) => {
    const stop = (): void => fail(new DOMException('Stopped.', 'AbortError'));
    if (signal?.aborted === true) stop();
    const timer = setTimeout(settle, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      stop();
    }, { once: true });
  });
}

/** Holds W and hops, which is enough for a straight row of blocks. Gives the last place it stood on when it falls. */
async function tryIt(room: BuiltRoom, tickRate: 64 | 128): Promise<Proof | Point> {
  let last: Point = room.spawn.at;
  const hop = hopping();
  try {
    const replay = recordRun(room, (live, tick) => {
      const { player } = live.sandbox;
      if (player.onGround && player.origin.z < last[2]) last = [player.origin.x, player.origin.y, player.origin.z];
      hop(live, tick);
    }, tickRate);
    return { replay: await encodeReplay(replay), ticks: replay.header.ticks };
  } catch {
    return last;
  }
}

async function proofOf(room: BuiltRoom, hash: string, text: string): Promise<Proof> {
  const judged = judgeRun(room, await decodeReplay(text), { hash });
  if (!judged.ok) throw new Error(judged.message);
  return { replay: text, ticks: judged.ticks };
}

/**
 * Stands in for the engine where the page around it is tried. Its runs are real, played by a script. How hard a
 * stage is, it makes up.
 */
export function pretendChecker(step: number = PRETEND_STEP): Checker {
  return async ({ map, tickRate, measures, run }: CheckRequest, { onProgress, signal }: CheckOptions = {}): Promise<CheckAnswer> => {
    const room = layMap(map);
    const hash = mapHash(room);
    const [finish] = room.zones.finish;
    if (finish === undefined || room.zones.start.length === 0) return { kind: 'refused', message: 'There is no finish yet, or no start. Draw them first.' };
    const stages = room.stages.length + 1;
    const go = async (kind: 'searching' | 'measuring'): Promise<void> => {
      for (let stage = 0; stage < stages; stage++) {
        onProgress?.(kind === 'searching' ? { kind, stage, stages, found: 0 } : { kind, stage, stages });
        await pause(step, signal);
      }
    };
    if (run === undefined) await go('searching');
    const tried = run === undefined ? await tryIt(room, tickRate) : null;
    if (tried !== null && !('replay' in tried)) {
      const [x, , z] = middleOf(finish);
      return { kind: 'open', hash, stuck: [{ stage: stages - 1, from: tried, to: [x, finish.min[1], z] }], seconds: (step * stages) / 1000 };
    }
    onProgress?.({ kind: 'joining' });
    const proof = await proofOf(room, hash, run ?? tried?.replay ?? '');
    onProgress?.({ kind: 'proven', proof });
    if (!measures) return { kind: 'proven', hash, proof, measures: [] };
    await go('measuring');
    const measured = Array.from({ length: stages }, (_, stage): StageMeasure => ({ stage, ...(PRETEND_MEASURES[stage % PRETEND_MEASURES.length] ?? PRETEND_MEASURES[0]) }));
    return { kind: 'proven', hash, proof, measures: measured };
  };
}
