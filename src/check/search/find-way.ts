import type { TurnTaking } from '../threads/turn-taking';
import { Explorer } from './explore';
import type { Miss } from './explore';
import type { Ground, Lessons } from './explore.types';
import { legsOf } from './legs';
import type { Leg } from './legs';
import { lessonsOf } from './lessons';

export interface FoundWay {
  /** Null when no way was found. */
  readonly legs: readonly Leg[] | null;
  /** The moves that worked on some way to the end of the stage. */
  readonly lessons: Lessons;
  /** What came closest, when no way was found. */
  readonly miss: Miss | null;
}

/** Looks for a way through one stage with a hand. With `route` it only goes where a known run went. It goes on for `more` seconds after the first way, to learn others. */
export async function findWay(ground: Ground, turns: TurnTaking, more: number, route?: Lessons): Promise<FoundWay> {
  const { simulator, surfaces, stage } = ground;
  const explorer = new Explorer(ground, route === undefined ? undefined : { taught: route });
  explorer.begin(simulator.atStage(stage, surfaces.slopes, 0));
  let until: number | null = null;
  while (explorer.nodes.size > 0 && (until === null || performance.now() < until)) {
    // Messages come in between, so nothing can be done side by side here.
    // oxlint-disable-next-line no-await-in-loop
    if (!(await turns.goesOn())) break;
    if (explorer.step() !== null) until ??= performance.now() + more * 1000;
  }
  const [goal] = explorer.goals;
  if (goal === undefined) return { legs: null, lessons: new Map(), miss: explorer.closestMiss() };
  return { legs: legsOf(goal), lessons: lessonsOf(explorer.nodes), miss: null };
}
