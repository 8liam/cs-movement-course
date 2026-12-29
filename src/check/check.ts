import { writeMap } from '../lib/map-file/write-map';
import { canMeasure } from './can-measure';
import type { CheckAnswer, CheckOptions, CheckRequest, Checker, StageMeasure } from './check.types';
import { CHECK_TEXT } from './check.config';
import { Hunt, range } from './hunt';
import type { FoundStage } from './hunt';
import { StageMeasurer } from './measure/measure';
import type { Lessons } from './search/explore.types';
import { Pool } from './threads/pool';
import type { OpenThread } from './threads/threads.types';
import { secondsSince } from './threads/turn-taking';

const stopped = (): DOMException => new DOMException(CHECK_TEXT.stopped, 'AbortError');

async function answer(pool: Pool, request: CheckRequest, tell: NonNullable<CheckOptions['onProgress']>): Promise<CheckAnswer> {
  const begun = performance.now();
  const { seed, patience, measures: isMeasured, run } = request;
  const threads = threadsOf(request);
  const ready = await pool.ready;
  if (ready.kind === 'refused') return { kind: 'refused', message: ready.message };
  const { hash, stages } = ready;

  let route: Lessons | undefined;
  let proof = null;
  if (run !== undefined) {
    const known = await pool.run({ kind: 'route', run }).result;
    if ('problem' in known) return { kind: 'refused', message: known.problem };
    ({ proof, route } = known);
  }
  const shared = { pool, threads, seed, ...(route === undefined ? {} : { route }) };
  let found: readonly (FoundStage | null)[] = range(stages).map(() => null);
  if (proof === null) {
    const hunted = await new Hunt({ ...shared, stages, patience, tell }).run();
    if ('stuck' in hunted) return { kind: 'open', hash, stuck: hunted.stuck, seconds: secondsSince(begun) };
    ({ proof, found } = hunted);
  }
  tell({ kind: 'proven', proof });

  const measures: StageMeasure[] = [];
  for (const [stage, way] of isMeasured && canMeasure(request.map) ? found.entries() : []) {
    tell({ kind: 'measuring', stage, stages });
    // One stage has all threads.
    // oxlint-disable-next-line no-await-in-loop
    measures.push(await new StageMeasurer(shared, stage).measure(way));
  }
  return { kind: 'proven', hash, proof, measures };
}

const threadsOf = ({ threads }: CheckRequest): number => Math.max(1, Math.floor(threads));

/** A check that runs in threads of this kind. */
export function createChecker(open: OpenThread): Checker {
  return async (request, { onProgress = () => {}, signal } = {}) => {
    if (signal?.aborted === true) throw stopped();
    const pool = new Pool(open, threadsOf(request), { kind: 'setup', map: writeMap(request.map) });
    const stop = (): void => void pool.close(stopped());
    signal?.addEventListener('abort', stop, { once: true });
    try {
      return await answer(pool, request, onProgress);
    } finally {
      signal?.removeEventListener('abort', stop);
      await pool.close();
    }
  };
}
