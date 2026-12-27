import { tidy } from '../moves/tidy';
import { vary } from '../moves/vary';
import { Explorer } from '../search/explore';
import type { Ground, Lessons } from '../search/explore.types';
import { isHop, legsOf } from '../search/legs';
import type { Leg } from '../search/legs';
import { keyOf, weigh } from '../search/lessons';
import type { Moment } from '../search/simulator';
import { secondsSince } from '../threads/turn-taking';
import { Person, byEase, promiseOf } from './person';
import type { Score, Way } from './person';
import { EASE, PERSON } from './person.config';
import { Tuner, newMove } from './tuner';

export interface Tuned extends Way {
  /** Only the moves that could change. There may be fewer of them than before. */
  readonly part: readonly Leg[];
  /** Which ones these were: the first, and the one after the last. */
  readonly within: readonly [number, number];
}

/** Searches again over the ways that are known, with a price on every move: how often it fails a person. The easiest ways come first. */
export function easyWays(ground: Ground, taught: Lessons, seconds: number): Way[] {
  const { simulator, surfaces, stage } = ground;
  const person = new Person(ground, PERSON.errors.practice);
  const explorer = new Explorer(ground, { costOf: person.costOf, taught });
  if (explorer.begin(simulator.atStage(stage, surfaces.slopes, 0)) === null) return [];
  const begun = performance.now();
  let weighed = 0;
  while (secondsSince(begun) < seconds) {
    explorer.step();
    if (secondsSince(begun) < weighed * EASE.weighEvery) continue;
    weigh(explorer.nodes, explorer.goals);
    weighed++;
  }
  const starts = person.starts();
  return explorer.goals
    .toSorted((a, b) => a.cost - b.cost)
    .slice(0, EASE.compared)
    .map((stop) => person.wayOf(starts, legsOf(stop), PERSON.crowd))
    .toSorted(byEase)
    .slice(0, EASE.kept);
}

/** Changes the moves of a way until more plays of a person work. `within` are the first move it may change and the one after the last. */
export function tuneWay(ground: Ground, legs: readonly Leg[], seconds: number, within: readonly [number, number]): Tuned {
  const person = new Person(ground, PERSON.errors.practice);
  const starts = person.starts();
  const tuner = new Tuner(person, ground, starts, legs, within);
  tuner.run(seconds);
  // Fresh plays, or luck would count as skill.
  return { ...person.wayOf(starts, tuner.route, PERSON.fresh), part: tuner.part, within };
}

/** Cuts a way at every floor that it goes on from to somewhere else: a player can stand still there. */
export function piecesOf(legs: readonly Leg[]): Leg[][] {
  const pieces: Leg[][] = [[]];
  for (const [index, leg] of legs.entries()) {
    const next = legs[index + 1];
    const rests = leg.isFloor && !leg.isGoal && next !== undefined && !isHop(next);
    pieces.at(-1)?.push({ ...leg, rests });
    if (rests) pieces.push([]);
  }
  return pieces.filter((piece) => piece.length > 0);
}

/**
 * Easy moves for one piece, from where the moves before it leave a person:
 * other ideas, from what worked before or new, then the best of them tuned. It
 * goes on until the piece is easy or the time is up. The answer is only about the piece.
 */
export function pieceWay(ground: Ground, before: readonly Leg[], piece: readonly Leg[], taught: Lessons, seconds: number): Way {
  const person = new Person(ground, PERSON.errors.practice);
  const starts = person.gather(person.starts(), before, PERSON.fresh).crowds.at(-1) ?? [];
  // The moves before it work so rarely that nobody got here this time.
  if (starts.length === 0) return { legs: piece, shares: piece.map(() => 0) };
  const { plays, ideas, rounds, search, easy, hopeless } = PERSON.piece;
  let ways = [person.wayOf(starts, piece, plays)];
  for (let round = 0; round < rounds && promiseOf(ways[0]?.shares ?? []) < easy ** piece.length; round++) {
    const begun = performance.now();
    while (secondsSince(begun) < (seconds / rounds) * search) {
      const legs = ideaFor(ground, person, taught, piece, ground.random.pick(starts));
      if (legs !== null) ways = [...ways, person.wayOf(starts, legs, plays)].toSorted(byEase).slice(0, ideas);
    }
    const each = ((seconds / rounds) * (1 - search)) / ways.length;
    ways = ways.map(({ legs }) => tuneFrom(ground, person, starts, legs, each)).toSorted(byEase);
    if (Math.min(...(ways[0]?.shares ?? [])) < hopeless) break;
  }
  return ways[0] ?? person.wayOf(starts, piece, plays);
}

/** Moves for a whole piece that work once, each made up for where the one before ended. */
function ideaFor(ground: Ground, person: Person, taught: Lessons, piece: readonly Leg[], start: Moment): Leg[] | null {
  const { random, surfaces } = ground;
  const { tries, known: often, change } = PERSON.piece;
  const legs: Leg[] = [];
  let at = start;
  for (const leg of piece) {
    const [from, to] = [leg.from, leg.to].map((id) => (id === null ? undefined : surfaces.all[id]));
    const isLeaving = from !== undefined && from === to && from.kind !== 'floor';
    const wasAir = legs.at(-1)?.isAir ?? false;
    const known = from === undefined || to === undefined ? [] : (taught.get(keyOf(from, wasAir, isLeaving ? null : to)) ?? []);
    let landed: Moment | null = null;
    for (let tried = 0; tried < tries && landed === null; tried++) {
      const old = random.chance(often) ? random.pick([leg.move, ...known]) : null;
      const move = old === null ? newMove(ground, leg, at) : tidy(vary(old, random, random.between(...change)));
      if (move === null) continue;
      landed = person.play(at, { ...leg, move });
      if (landed !== null) legs.push({ ...leg, move });
    }
    if (landed === null) return null;
    at = landed;
  }
  return legs;
}

function tuneFrom(ground: Ground, person: Person, starts: readonly Moment[], legs: readonly Leg[], seconds: number): Way {
  const tuner = new Tuner(person, ground, starts, legs, [0, legs.length]);
  tuner.run(seconds);
  return person.wayOf(starts, tuner.route, PERSON.fresh);
}

/** Puts the parts that several threads worked on into one way. Each one stays only if the whole way gets easier with it. */
export function mergeWays(ground: Ground, legs: readonly Leg[], tuned: readonly Tuned[]): Way {
  const person = new Person(ground, PERSON.errors.practice);
  const starts = person.starts();
  let best = person.wayOf(starts, legs, PERSON.fresh);
  // From the last one on, so that the places of the others stay the same.
  for (const { part, within: [from, to] } of tuned.toSorted((a, b) => b.within[0] - a.within[0])) {
    const next = person.wayOf(starts, best.legs.toSpliced(from, to - from, ...part), PERSON.fresh);
    if (byEase(next, best) < 0) best = next;
  }
  return best;
}

/** The number for a way, from plays that had no part in choosing it. */
export function scoreWay(ground: Ground, legs: readonly Leg[]): Score {
  const person = new Person(ground, PERSON.errors.score);
  const starts = person.starts();
  return starts.length === 0 ? { worked: 0, tries: 0 } : person.score(starts, legs, PERSON.plays);
}
