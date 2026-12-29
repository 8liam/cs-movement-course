import * as z from 'zod/mini';
import { REPLAY_LIMITS } from '../replay/replay.config';

/** The fastest way through each part of a map, in ticks: to every stage, and to the finish. Null for one never done. */
export type StageBests = (number | null)[];

/** For runs without a teleport, and for those with some. By the hash of the map, which has its tick rate in it. */
export interface BestStages {
  readonly pro: Record<string, StageBests>;
  readonly tp: Record<string, StageBests>;
}

const ticksSchema = z.int().check(z.gte(1), z.lte(REPLAY_LIMITS.ticks));
const listSchema = z.array(z.catch(z.nullable(ticksSchema), null));

/** Without a prototype, so that no key finds anything that was not saved. */
function keep(entries: Record<string, unknown>): Record<string, StageBests> {
  const kept: Record<string, StageBests> = Object.create(null);
  for (const [hash, value] of Object.entries(entries)) {
    const list = listSchema.safeParse(value);
    if (list.success) kept[hash] = list.data;
  }
  return kept;
}

const mapsSchema = z.pipe(z.catch(z.record(z.string(), z.unknown()), {}), z.transform(keep));

export function noStages(): BestStages {
  return { pro: keep({}), tp: keep({}) };
}

export const bestStagesSchema = z.catch(z.object({ pro: mapsSchema, tp: mapsSchema }), noStages);

/** One for each part. */
export function stagesOf(list: Readonly<Record<string, StageBests>>, hash: string, parts: number): StageBests {
  return Array.from({ length: parts }, (_, index) => list[hash]?.[index] ?? null);
}

/** Takes the parts that are faster than before. True when there is one. */
export function keepStages(list: Record<string, StageBests>, hash: string, times: StageBests): boolean {
  const before = stagesOf(list, hash, times.length);
  const after = before.map((best, index) => {
    const time = times[index] ?? null;
    return best === null || (time !== null && time < best) ? time : best;
  });
  if (after.every((time, index) => time === before[index])) return false;
  list[hash] = after;
  return true;
}
