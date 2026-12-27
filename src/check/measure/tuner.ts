import type { ProMove } from '../hand/pro-bot.types';
import type { Random } from '../moves/random';
import { tidy } from '../moves/tidy';
import { vary } from '../moves/vary';
import type { Ground } from '../search/explore.types';
import type { Leg } from '../search/legs';
import type { Moment } from '../search/simulator';
import { secondsSince } from '../threads/turn-taking';
import { promiseOf } from './person';
import type { Crowded, Person } from './person';
import { PERSON } from './person.config';

/** Another idea for the same way, not a change of an old one. */
export function newMove({ moves, surfaces }: Ground, { from, to }: Leg, moment: Moment): ProMove | null {
  const [left, next] = [from, to].map((id) => (id === null ? null : (surfaces.all[id] ?? null)));
  if (left === undefined || left === null || next === undefined || next === null) return null;
  const move = left === next && left.kind !== 'floor' ? moves.leave(moment, left) : moves.to(moment, left, next);
  return move === null ? null : tidy(move);
}

/** A route with other moves from `index` on. */
interface Change {
  readonly legs: Leg[];
  readonly index: number;
  /** How many moves are new there, and how many old ones they take the place of. */
  readonly now: number;
  readonly old: number;
}

/** Changes the moves of a route one by one so that more plays of a person work. */
export class Tuner {
  private readonly person: Person;
  private readonly ground: Ground;
  private readonly random: Random;
  private readonly starts: readonly Moment[];
  private legs: Leg[];
  private crowded: Crowded;
  /** The first move that it may change, and the one after the last. */
  private readonly from: number;
  private to: number;
  /** How well the moves from one on worked, by that one and how many. Forgotten with every change. */
  private readonly known = new Map<string, number>();

  constructor(person: Person, ground: Ground, starts: readonly Moment[], legs: readonly Leg[], [from, to]: readonly [number, number]) {
    this.person = person;
    this.ground = ground;
    this.random = ground.random;
    this.starts = starts;
    this.legs = [...legs];
    this.from = from;
    this.to = to;
    this.crowded = person.gather(starts, legs, PERSON.fresh);
  }

  get route(): readonly Leg[] {
    return this.legs;
  }

  /** Only the moves that it was allowed to change. */
  get part(): readonly Leg[] {
    return this.legs.slice(this.from, this.to);
  }

  run(seconds: number): void {
    const begun = performance.now();
    let kept = 0;
    let sure = { legs: this.legs, to: this.to, crowded: this.crowded };
    const settle = (): void => {
      this.crowded = this.person.gather(this.starts, this.legs, PERSON.fresh);
      // A change can look good for a few moves and spoil a later one.
      if (promiseOf(this.crowded.shares) < promiseOf(sure.crowded.shares)) ({ legs: this.legs, to: this.to, crowded: this.crowded } = sure);
      else sure = { legs: this.legs, to: this.to, crowded: this.crowded };
      this.known.clear();
    };
    while (secondsSince(begun) < seconds) {
      if (!this.change()) continue;
      this.known.clear();
      if (++kept % PERSON.refresh === 0) settle();
    }
    settle();
  }

  private change(): boolean {
    const { random, legs, crowded, from, to } = this;
    // Moves that fail often get most of the turns.
    const turns = legs.map((_, index) => (index < from || index >= to ? -1 : random.next() * (PERSON.turns - (crowded.shares[index] ?? 0))));
    const first = turns.indexOf(Math.max(...turns));
    // Where nobody gets to, the move before is to blame.
    const isBefore = (crowded.crowds[first]?.length ?? 0) === 0 || random.chance(PERSON.also);
    const crowd = crowded.crowds[isBefore ? Math.max(from, first - 1) : first] ?? [];
    if (crowd.length === 0) return false;
    const change = this.propose(isBefore ? Math.max(from, first - 1) : first, crowd);
    if (change === null || !this.isBetter(crowd, change)) return false;
    this.legs = change.legs;
    this.to += change.now - change.old;
    this.crowded = this.person.gather(this.starts, change.legs, PERSON.crowd, change.index, crowded);
    return true;
  }

  private propose(index: number, crowd: readonly Moment[]): Change | null {
    const { random, legs, to } = this;
    const leg = legs[index];
    if (leg === undefined) return null;
    const isHop = !leg.isAir && leg.from !== null && leg.from === leg.to;
    if (isHop && to - this.from > 1 && random.chance(PERSON.drop)) return { legs: legs.toSpliced(index, 1), index, now: 0, old: 1 };
    const share = this.crowded.shares[index] ?? 0;
    const fresh = random.chance(PERSON.fresher * (1 - share)) ? newMove(this.ground, leg, random.pick(crowd)) : null;
    const size = random.between(...PERSON.change.size) ** PERSON.change.power;
    const changed = [...legs];
    changed[index] = { ...leg, move: fresh ?? tidy(vary(leg.move, random, size)), rests: !leg.isAir && random.chance(PERSON.rest) ? !leg.rests : leg.rests };
    const next = legs[index + 1];
    if (next !== undefined && index + 1 < to && random.chance(PERSON.also)) changed[index + 1] = { ...next, move: tidy(vary(next.move, random, size)) };
    return { legs: changed, index, now: 1, old: 1 };
  }

  /** Plays the new moves a few times, and more often the longer it looks good. */
  private isBetter(crowd: readonly Moment[], { legs, index, now, old }: Change): boolean {
    const after = Math.min(PERSON.window, this.legs.length - index) - old;
    const key = `${index} ${old + after}`;
    const [most] = PERSON.compare.toReversed();
    const before = this.known.get(key) ?? this.through(crowd, this.legs, index, index + old + after, most?.plays ?? 1) / (most?.plays ?? 1);
    this.known.set(key, before);
    let [worked, plays] = [0, 0];
    for (const { plays: until, slack } of PERSON.compare) {
      worked += this.through(crowd, legs, index, index + now + after, until - plays);
      plays = until;
      if (worked / plays < before - slack) return false;
    }
    return worked / plays > before || (now < old && worked / plays >= before);
  }

  /** How many plays get from one move to another. Getting part of the way counts a little. */
  private through(crowd: readonly Moment[], legs: readonly Leg[], first: number, end: number, plays: number): number {
    if (first >= end) return plays;
    let worked = 0;
    for (let play = 0; play < plays; play++) {
      let at: Moment | null = this.random.pick(crowd);
      for (let index = first; index < end && at !== null; index++) {
        const leg = legs[index];
        at = leg === undefined ? null : this.person.play(at, leg);
        if (at !== null) worked += index === end - 1 ? 1 : PERSON.partly;
      }
    }
    return worked;
  }
}
