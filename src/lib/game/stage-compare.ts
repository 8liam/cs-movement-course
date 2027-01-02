import type { TickRate } from '../room/room.types';
import type { StageBests } from '../storage/best-stages';
import type { Against, Clocked, Split, StageTable } from './stage-compare.types';

/** Ticks from each stage to the next, the way from the start and the one to the finish as well. */
export function partsOf(stages: readonly number[], ticks: number): number[] {
  return [...stages, ticks].map((clock, index) => clock - (stages[index - 1] ?? 0));
}

/** The first one that is there: whoever is raced, the player's own best, the record. */
export function pickAgainst({ rival, best, record }: Readonly<Record<Against['kind'], Against | null>>): Against | null {
  return rival ?? best ?? record;
}

export function splitAt(stage: number | null, ticks: number, tickRate: TickRate, against: Against | null): Split {
  const than = stage === null ? against?.ticks : against?.stages?.[stage - 1];
  return { stage, ticks, tickRate, than: than ?? null, against };
}

/** The parts of a finished run. `before` is the best of each part until this run, and `best` is with it. */
export function tableOf(
  { ticks, stages }: Clocked & { readonly stages: readonly number[] },
  tickRate: TickRate,
  against: Against | null,
  before: StageBests,
): StageTable {
  const others = against === null || against.stages === null ? null : partsOf(against.stages, against.ticks);
  const rows = partsOf(stages, ticks).map((time, index) => {
    const known = before[index] ?? null;
    return {
      stage: index < stages.length ? index + 1 : null,
      ticks: time,
      than: others?.[index] ?? null,
      best: Math.min(time, known ?? time),
      isNew: known !== null && time < known,
    };
  });
  return { rows, ticks, tickRate, than: against?.ticks ?? null, against, bestTogether: rows.reduce((sum, { best }) => sum + best, 0) };
}
