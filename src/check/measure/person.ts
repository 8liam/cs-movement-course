import { HAND_STARTS } from '../hand/hand.config';
import { LAND } from '../search/explore.config';
import type { CostOf, Ground } from '../search/explore.types';
import { legTo, playLeg } from '../search/legs';
import type { Leg } from '../search/legs';
import type { Moment } from '../search/simulator';
import { hasReached, settleAt } from '../search/where';
import { PERSON } from './person.config';

/** A way through a stage and how often a person gets through on it. */
export interface Way {
  readonly legs: readonly Leg[];
  /** The part of the plays of each move that work, from where the one before leaves a person. */
  readonly shares: readonly number[];
}

export interface Score {
  readonly worked: number;
  readonly tries: number;
}

/** Shares multiplied, where a move that never worked counts as the least that the plays can tell. That puts ways in order that nobody gets through. */
export const promiseOf = (shares: readonly number[]): number => shares.reduce((product, share) => product * Math.max(share, 1 / (2 * PERSON.fresh)), 1);

/** The one that works more often first. */
export const byEase = (a: Way, b: Way): number => promiseOf(b.shares) - promiseOf(a.shares);

/** Someone who makes the errors of a person: a little early or late, a little beside, and never the same twice. */
export class Person {
  private readonly ground: Ground;
  private readonly errors: number;

  /** `errors` is how large they are. */
  constructor(ground: Ground, errors: number) {
    this.ground = ground;
    this.errors = errors;
  }

  /** Standing at the start of the stage, once for each hand. */
  starts(): Moment[] {
    const { simulator, surfaces: { slopes }, stage } = this.ground;
    return HAND_STARTS.flatMap((time) => {
      const moment = simulator.atStage(stage, slopes, time);
      const landed = simulator.play(moment, settleAt(moment), LAND);
      return landed.kind === 'ended' ? [landed.moment] : [];
    });
  }

  /** The moment it ends in, or null when it did not work this time. */
  play(from: Moment, leg: Leg): Moment | null {
    return playLeg(this.ground, from, leg, this.errors);
  }

  /** What a move costs in a search for an easy way. */
  readonly costOf: CostOf = (from, move, to) => {
    const { simulator, stage } = this.ground;
    const leg = legTo(from, move, to.place, hasReached(simulator, to.moment, stage));
    let worked = 0;
    for (let play = 0; play < PERSON.quick; play++) if (this.play(from.moment, leg) !== null) worked++;
    return -Math.log((worked + 0.5) / (PERSON.quick + 1));
  };

  /**
   * Plays every move from the moments that the one before it left. `known` is
   * what was gathered before the moves from `first` on changed.
   */
  gather(starts: readonly Moment[], legs: readonly Leg[], plays: number, first = 0, known: Crowded = NOBODY): Crowded {
    const { random } = this.ground;
    const crowds = first === 0 ? [[...starts]] : known.crowds.slice(0, first + 1);
    const shares = known.shares.slice(0, first);
    for (const [index, leg] of legs.entries()) {
      if (index < first) continue;
      const crowd = crowds[index] ?? [];
      const next: Moment[] = [];
      for (let play = 0; play < plays && crowd.length > 0; play++) {
        const moment = this.play(random.pick(crowd), leg);
        if (moment !== null) next.push(moment);
      }
      crowds.push(next);
      shares.push(next.length / plays);
    }
    return { crowds, shares };
  }

  wayOf(starts: readonly Moment[], legs: readonly Leg[], plays: number): Way {
    return { legs, shares: this.gather(starts, legs, plays).shares };
  }

  /** How often all moves of a way work, one after the other. */
  score(starts: readonly Moment[], legs: readonly Leg[], tries: number): Score {
    let worked = 0;
    for (let play = 0; play < tries; play++) {
      let at: Moment | null = this.ground.random.pick(starts);
      for (const leg of legs) {
        at = this.play(at, leg);
        if (at === null) break;
      }
      if (at !== null && legs.length > 0) worked++;
    }
    return { worked, tries };
  }
}

export interface Crowded {
  /** Moments before each move, as errors spread them. */
  readonly crowds: Moment[][];
  /** Part of the plays of each move that work, from those moments. */
  readonly shares: number[];
}

const NOBODY: Crowded = { crowds: [], shares: [] };

