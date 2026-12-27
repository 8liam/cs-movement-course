import type { CheckProgress, Proof, Stuck } from './check.types';
import { HUNT } from './hunt.config';
import type { Miss } from './search/explore';
import type { Lessons } from './search/explore.types';
import type { Leg } from './search/legs';
import type { Pool, Working } from './threads/pool';
import { secondsSince } from './threads/turn-taking';

export interface FoundStage {
  readonly legs: readonly Leg[];
  readonly lessons: Lessons;
}

export interface HuntOptions {
  readonly pool: Pool;
  readonly threads: number;
  /** Of the map, one more than it has gates. */
  readonly stages: number;
  readonly seed: number;
  readonly patience: number;
  /** Where a known run went. The search then goes nowhere else. */
  readonly route?: Lessons;
  readonly tell: (progress: CheckProgress) => void;
}

interface StageSearch {
  readonly stage: number;
  searches: number;
  found: FoundStage | null;
  closest: Miss | null;
  readonly running: Set<Working<unknown>>;
}

export type Hunted = { readonly proof: Proof; readonly found: readonly FoundStage[] } | { readonly stuck: readonly Stuck[] };

export const range = (length: number): number[] => Array.from({ length }, (_, index) => index);
export const seedOf = (seed: number, index: number): number => seed * HUNT.seeds + index;

/** The search for a run, on all threads: each stage by itself, then all of them in one go. */
export class Hunt {
  private readonly options: HuntOptions;
  private readonly begun = performance.now();
  private readonly searches: readonly StageSearch[];

  constructor(options: HuntOptions) {
    this.options = options;
    this.searches = range(options.stages).map((stage) => ({ stage, searches: 0, found: null, closest: null, running: new Set() }));
  }

  async run(): Promise<Hunted> {
    const { searches, options: { threads, tell } } = this;
    await Promise.all(range(threads).map(() => this.searchStages()));
    const found = searches.flatMap(({ found: way }) => (way === null ? [] : [way]));
    if (found.length < searches.length) {
      return { stuck: searches.flatMap(({ stage, found: way, closest }) => (way === null ? [{ stage, from: closest?.from ?? null, to: closest?.to ?? null }] : [])) };
    }
    tell({ kind: 'joining' });
    const proof = await this.join(found);
    // Every stage can be done, only not in one go. Where that failed says little about the map.
    return proof === null ? { stuck: searches.map(({ stage }) => ({ stage, from: null, to: null })) } : { proof, found };
  }

  private get left(): number {
    return this.options.patience - secondsSince(this.begun);
  }

  /** What one thread does: the stage with the fewest searches is next, until every stage has a way. */
  private async searchStages(): Promise<void> {
    const { pool, seed, threads, patience, route, tell } = this.options;
    const { searches } = this;
    const each = Math.min(HUNT.longest, patience * HUNT.part, (patience * threads) / searches.length);
    while (this.left > 0) {
      const [next] = searches.filter(({ found }) => found === null).toSorted((a, b) => a.searches - b.searches);
      if (next === undefined) return;
      tell({ kind: 'searching', stage: next.stage, stages: searches.length, found: searches.filter(({ found }) => found !== null).length });
      const work = pool.run({ kind: 'find', stage: next.stage, seed: seedOf(seed, next.searches++), seconds: Math.min(each, this.left), more: 0, ...(route === undefined ? {} : { route }) });
      next.running.add(work);
      // A thread does one search after the other.
      // oxlint-disable-next-line no-await-in-loop
      const { legs, lessons, miss } = await work.result;
      next.running.delete(work);
      if (miss !== null && miss.missedBy < (next.closest?.missedBy ?? Infinity)) next.closest = miss;
      if (legs === null || next.found !== null) continue;
      next.found = { legs, lessons };
      for (const other of next.running) other.stop();
    }
  }

  /** Every thread tries to join the same ways with other random numbers. The first proof that holds is it. */
  private async join(found: readonly FoundStage[]): Promise<Proof | null> {
    const { pool, seed, threads } = this.options;
    const running = new Set<Working<unknown>>();
    let proof: Proof | null = null;
    let tries = 0;
    const joinStages = async (): Promise<void> => {
      while (proof === null && this.left > 0) {
        const work = pool.run({ kind: 'join', seed: seedOf(seed, tries++), seconds: this.left, stages: found.map(({ legs }) => legs) });
        running.add(work);
        // oxlint-disable-next-line no-await-in-loop
        const result = await work.result;
        // Another thread may have had one in the meantime.
        if (proof === null) proof = result;
        running.delete(work);
      }
      for (const other of running) other.stop();
    };
    await Promise.all(range(threads).map(joinStages));
    return proof;
  }
}
