import { layMap } from '../../src/lib/map-file/lay-map';
import { mapHash } from '../../src/lib/map-file/map-hash';
import { judgeRun } from '../../src/lib/replay/judge-run';
import { decodeReplay } from '../../src/lib/replay/replay-codec';
import { FIXTURE_RUNS } from '../../src/lib/testing/fixture-runs';
import { FIXTURE_TEXTS, mustRead } from '../../src/lib/testing/map-files';
import type { Checks } from './browsers.types';

/** The runs that the check found, judged. Each has to finish everywhere, on the same tick and in the same way. */
export const RUN_CHECKS: Checks = Object.fromEntries(
  [...FIXTURE_RUNS].map(([id, run]) => [
    `found run through ${id}`,
    async () => {
      const room = layMap(mustRead(FIXTURE_TEXTS.get(id) ?? ''), id);
      const judgement = judgeRun(room, await decodeReplay(run), { hash: mapHash(room) });
      return judgement.ok ? [judgement.ticks, ...judgement.stages, judgement.checksum].join(' ') : judgement.message;
    },
  ]),
);
