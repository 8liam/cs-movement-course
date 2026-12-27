import type { StageMeasure } from '../check.types';
import { range, seedOf } from '../hunt';
import type { FoundStage } from '../hunt';
import type { Lessons } from '../search/explore.types';
import { isHop } from '../search/legs';
import type { Leg } from '../search/legs';
import { mergeLessons } from '../search/lessons';
import type { Pool } from '../threads/pool';
import { hardnessOf } from './hardness';
import { MEASURE } from './measure.config';
import { byEase, promiseOf } from './person';
import type { Way } from './person';
import { piecesOf } from './ways';

export interface MeasureOptions {
  readonly pool: Pool;
  readonly threads: number;
  readonly seed: number;
  /** Where a known run went. The ways that are tried then go nowhere else. */
  readonly route?: Lessons;
}

interface Time {
  readonly each: number;
  readonly least: number;
  readonly most: number;
}

const secondsFor = (moves: number, { each, least, most }: Time): number => Math.min(most, Math.max(least, moves * each));
const isEnough = ({ shares }: Way): boolean => promiseOf(shares) >= MEASURE.enough;
const isFine = ({ shares }: Way): boolean => promiseOf(shares) >= MEASURE.fine;
const isHopeless = ({ shares }: Way): boolean => promiseOf(shares) < MEASURE.hopeless;

/**
 * How often a person gets through one stage: looks for the easiest way that it
 * can find, in steps that each take all threads, then plays that one with errors.
 */
export class StageMeasurer {
  private readonly options: MeasureOptions;
  private readonly stage: number;
  /** Another one for every piece of work. */
  private seeds = 0;

  constructor(options: MeasureOptions, stage: number) {
    this.options = options;
    this.stage = stage;
  }

  /** `found` is a way that the search for a run has found, when there was one. */
  async measure(found: FoundStage | null): Promise<StageMeasure> {
    const { pool } = this.options;
    const { stage } = this;
    const way = await this.easiest(found);
    if (way === null) return { stage, hardness: null, worked: 0, tries: 0 };
    const { legs } = way;
    const { worked, tries } = await pool.run({ kind: 'score', stage, seed: this.nextSeed(), legs }).result;
    return { stage, hardness: hardnessOf(worked, tries), worked, tries };
  }

  private nextSeed(): number {
    return seedOf(this.options.seed, this.seeds++);
  }

  private onAll<Result>(work: (copy: number) => Promise<Result>): Promise<Result[]> {
    return Promise.all(range(this.options.threads).map(work));
  }

  /** Null when no way was found, which can happen along the way of a run. */
  private async easiest(found: FoundStage | null): Promise<Way | null> {
    const { pool, route } = this.options;
    const { stage } = this;
    const { learn, ease } = MEASURE;
    const learned = await this.onAll(() => pool.run({ kind: 'find', stage, seed: this.nextSeed(), ...learn, ...(route === undefined ? {} : { route }) }).result);
    const legs = found?.legs ?? learned.find((search) => search.legs !== null)?.legs ?? null;
    if (legs === null) return null;
    const lessons = mergeLessons([...(found === null ? [] : [found.lessons]), ...learned.map((search) => search.lessons)]);
    const attempt = async (): Promise<Way> => {
      const eased = (await this.onAll(() => pool.run({ kind: 'ease', stage, seed: this.nextSeed(), seconds: secondsFor(legs.length, ease), lessons }).result)).flat().toSorted(byEase);
      return this.tuned([...eased, { legs, shares: legs.map(() => 0) }]);
    };
    let tuned = await attempt();
    if (isFine(tuned)) return tuned;
    // Tuning can end in a way that gets no better although an easier one is near, so it begins once more.
    [tuned = tuned] = [tuned, await attempt()].toSorted(byEase);
    if (isFine(tuned) || isHopeless(tuned)) return tuned;
    const pieced = await this.pieceByPiece(tuned.legs, lessons);
    if (pieced === null) return tuned;
    const [best = tuned] = [tuned, await this.tuned([pieced, tuned])].toSorted(byEase);
    return best;
  }

  /** Tunes a few ways in rounds that leave out the hard ones. Once a single way is left, every thread takes a part of it. */
  private async tuned(from: readonly Way[]): Promise<Way> {
    const { tune } = MEASURE;
    let ways = from;
    let best = ways[0] ?? { legs: [], shares: [] };
    for (let round = 0, idle = 0; round < tune.rounds && idle < tune.idle && !isEnough(best); round++) {
      // Each round starts from the best of the one before.
      // oxlint-disable-next-line no-await-in-loop
      ways = await this.tuneRound(round, ways.slice(0, tune.ways[round] ?? 1));
      const [next] = ways;
      if (next === undefined) break;
      const isComparing = round < tune.ways.length;
      idle = isComparing || promiseOf(next.shares) > promiseOf(best.shares) * tune.gain ? 0 : idle + 1;
      if (byEase(next, best) < 0) best = next;
      if (round + 1 >= tune.hopeless.after && promiseOf(best.shares) < tune.hopeless.share) break;
      ways = [best, ...ways];
    }
    return best;
  }

  private async tuneRound(round: number, ways: readonly Way[]): Promise<Way[]> {
    const { pool, threads } = this.options;
    const { stage } = this;
    const [way] = ways;
    const tuned = await this.onAll((copy) => {
      const { legs } = ways[copy % ways.length] ?? { legs: [] };
      const within: [number, number] = ways.length > 1 ? [0, legs.length] : partOf(legs.length, copy, threads, round);
      return pool.run({ kind: 'tune', stage, seed: this.nextSeed(), seconds: secondsFor(legs.length, MEASURE.tune), legs, within }).result;
    });
    if (ways.length > 1 || way === undefined) return tuned.map(({ legs, shares }) => ({ legs, shares })).toSorted(byEase);
    return [await pool.run({ kind: 'merge', stage, seed: this.nextSeed(), legs: way.legs, tuned }).result];
  }

  /**
   * The same way for someone who stands still on every floor. Each piece between
   * two rests is solved from where the one before leaves a person. Where that
   * goes badly, a jump may need the speed of the one before it: then both are
   * solved again as one, without the rest. Null when that gets nowhere.
   */
  private async pieceByPiece(legs: readonly Leg[], lessons: Lessons): Promise<Way | null> {
    const { poor, longest } = MEASURE.pieces;
    const isPoor = ({ shares }: Way): boolean => Math.min(...shares) < poor;
    const done: { readonly piece: readonly Leg[]; readonly way: Way }[] = [];
    const legsSoFar = (count = done.length): Leg[] => done.slice(0, count).flatMap(({ way }) => way.legs);
    // Every piece begins where the one before ends.
    /* oxlint-disable no-await-in-loop */
    for (const next of piecesOf(legs)) {
      let piece = next;
      let way = await this.solvePiece(legsSoFar(), piece, lessons);
      for (let before = done.at(-1); before !== undefined && isPoor(way) && piece.length < longest; before = done.at(-1)) {
        const joined = [...before.piece.map((leg) => ({ ...leg, rests: false })), ...piece];
        const other = await this.solvePiece(legsSoFar(done.length - 1), joined, lessons);
        // When nothing works yet, the speed has to come from still further back.
        if (isWorking(way) && productOf(other) <= productOf(before.way) * productOf(way)) break;
        done.pop();
        [piece, way] = [joined, other];
      }
      if (!isWorking(way)) return null;
      done.push({ piece, way });
    }
    return this.options.pool.run({ kind: 'merge', stage: this.stage, seed: this.nextSeed(), legs: legsSoFar(), tuned: [] }).result;
    /* oxlint-enable no-await-in-loop */
  }

  /** The best that all threads find for one piece. */
  private async solvePiece(before: readonly Leg[], piece: readonly Leg[], lessons: Lessons): Promise<Way> {
    // Whoever stands can begin from anywhere on a floor, so half of them leave out the hops on it. The next jump may need their speed.
    const short = piece.filter((leg) => !isHop(leg));
    const kinds = short.length === 0 ? [piece] : [short, piece];
    const ways = await this.onAll((copy) => {
      const moves = kinds[copy % kinds.length] ?? piece;
      return this.options.pool.run({ kind: 'piece', stage: this.stage, seed: this.nextSeed(), seconds: secondsFor(moves.length, MEASURE.pieces), before, piece: moves, lessons }).result;
    });
    return ways.reduce((a, b) => (byEase(b, a) < 0 ? b : a));
  }
}

const productOf = ({ shares }: Way): number => shares.reduce((product, share) => product * share, 1);
const isWorking = (way: Way): boolean => productOf(way) > 0;

/**
 * The moves that one of several threads may change. The last one of each part
 * stays as it is: it takes up what changes before it, so that the next part
 * still begins the way it did. The borders move on with every round.
 */
function partOf(length: number, index: number, parts: number, round: number): [number, number] {
  const wide = length / parts;
  const borderOf = (border: number): number => (border === 0 ? 0 : border === parts ? length : Math.min(length, Math.floor(border * wide + (round % Math.ceil(wide)))));
  const [from, to] = [borderOf(index), borderOf(index + 1)];
  // Too few moves for a thread of their own: this one takes the whole way.
  if (to - from < MEASURE.tune.alone) return [0, length];
  return [from, to === length ? to : to - 1];
}
