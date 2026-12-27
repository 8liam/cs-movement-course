import type { ProMove } from '../hand/pro-bot.types';
import { tidy } from '../moves/tidy';
import { vary } from '../moves/vary';
import { secondsSince } from '../threads/turn-taking';
import type { TurnTaking } from '../threads/turn-taking';
import { Explorer, limitsOf, sizeOf } from './explore';
import { LAND, STAND } from './explore.config';
import type { Ground, Stop } from './explore.types';
import { JOIN } from './join.config';
import type { Lab } from './lab';
import { playLeg } from './legs';
import type { Leg } from './legs';
import { feetOf } from './simulator';
import type { Moment, Tick } from './simulator';
import { hasReached, placeOf, settleAt } from './where';

/** A moment of the one run through the whole room, with all moves before it. */
interface Link {
  readonly moment: Moment;
  readonly before: Link | null;
  /** Null for standing still. */
  readonly move: ProMove | null;
}

/**
 * Joins the ways through the stages to one run from the spawn to the finish.
 * Each was found from the start of its stage. Whoever comes in from the stage
 * before stands somewhere else, so the moves are fitted again.
 */
export class Joiner {
  private readonly lab: Lab;
  private readonly seed: number;
  private readonly turns: TurnTaking;

  constructor(lab: Lab, seed: number, turns: TurnTaking) {
    this.lab = lab;
    this.seed = seed;
    this.turns = turns;
  }

  /** The keys and turns of a run, or null when it did not get through some stage. */
  async join(stages: readonly (readonly Leg[])[]): Promise<readonly Tick[] | null> {
    const { simulator, surfaces } = this.lab;
    let arrivals: readonly Link[] = [{ moment: simulator.atSpawn(surfaces.slopes, 0), before: null, move: null }];
    for (const [stage, legs] of stages.entries()) {
      const ground = this.lab.groundOf(stage, this.seed);
      const starts = arrivals.flatMap((link) => this.settled(ground, link));
      // Each stage begins where the one before ended.
      // oxlint-disable-next-line no-await-in-loop
      const fitted = await this.fit(ground, starts, legs);
      // oxlint-disable-next-line no-await-in-loop
      arrivals = fitted.length > 0 ? fitted : await this.search(ground, starts);
    }
    const [end] = arrivals;
    return end === undefined ? null : this.record(end);
  }

  /** On the ground, and once more after standing still for a moment. */
  private settled({ simulator }: Ground, from: Link): Link[] {
    const landed: Link[] = [];
    if (from.moment.body.onGround) landed.push(from);
    else {
      const move = settleAt(from.moment);
      const outcome = simulator.play(from.moment, move, LAND);
      if (outcome.kind === 'ended') landed.push({ moment: outcome.moment, before: from, move });
    }
    return landed.flatMap((link) => {
      const moment = simulator.rest(link.moment, STAND);
      return moment === null ? [link] : [link, { moment, before: link, move: null }];
    });
  }

  /** The known moves, changed a little where they no longer work. Gives some ways to get to the end of the stage. */
  private async fit(ground: Ground, starts: readonly Link[], legs: readonly Leg[]): Promise<readonly Link[]> {
    const crowds: Link[][] = [[...starts], ...legs.map(() => [])];
    const begun = performance.now();
    let left = JOIN.back * legs.length;
    for (let index = 0; index < legs.length; ) {
      const leg = legs[index];
      const crowd = crowds[index] ?? [];
      const next = crowds[index + 1] ?? [];
      if (leg === undefined || crowd.length === 0) return [];
      // oxlint-disable-next-line no-await-in-loop
      if (!(await this.fill(ground, crowd, leg, next))) return [];
      if (next.length > 0) index++;
      else if (index === 0 || left-- <= 0 || secondsSince(begun) > JOIN.fit) return [];
      else index--;
    }
    return crowds.at(-1) ?? [];
  }

  /** Plays one move from the moments of a crowd and adds where it ended to the next one. False when the time is up. */
  private async fill(ground: Ground, crowd: readonly Link[], leg: Leg, next: Link[]): Promise<boolean> {
    const { random } = ground;
    const most = next.length + (leg.isGoal ? JOIN.arrivals : JOIN.crowd);
    let end: number = JOIN.tries;
    for (let tried = 0; tried < end && next.length < most; tried++) {
      // oxlint-disable-next-line no-await-in-loop
      if (!(await this.turns.goesOn())) return false;
      // First every moment with the move as it is.
      const known = crowd[tried];
      const link = known === undefined ? this.follow(ground, random.pick(crowd), { ...leg, move: tidy(vary(leg.move, random, sizeOf(random))) }) : this.follow(ground, known, leg);
      if (link === null) continue;
      next.push(link);
      if (leg.isGoal) end = Math.min(end, tried + JOIN.moreTries);
    }
    return true;
  }

  private follow(ground: Ground, from: Link, leg: Leg): Link | null {
    const moment = playLeg(ground, from.moment, { ...leg, rests: false }, true);
    if (moment === null) return null;
    const link: Link = { moment, before: from, move: leg.move };
    if (!leg.rests) return link;
    const still = ground.simulator.rest(moment, STAND);
    return still === null ? null : { moment: still, before: link, move: null };
  }

  /** Looks for any ways from here to the end of the stage. */
  private async search(ground: Ground, starts: readonly Link[]): Promise<readonly Link[]> {
    if (starts.length === 0) return [];
    const explorer = new Explorer(ground);
    const links = new Map<Stop, Link>();
    for (const link of starts) links.set(explorer.beginAt(link.moment, placeOf(ground.surfaces, link.moment, null)), link);
    const linkOf = (stop: Stop): Link | null => {
      const known = links.get(stop);
      if (known !== undefined) return known;
      const before = stop.by === null ? null : linkOf(stop.by.from);
      return before === null || stop.by === null ? null : { moment: stop.moment, before, move: stop.by.move };
    };
    let until = performance.now() + JOIN.search * 1000;
    // oxlint-disable-next-line no-await-in-loop
    while (explorer.goals.length < JOIN.arrivals && performance.now() < until && (await this.turns.goesOn())) {
      if (explorer.step() !== null) until = Math.min(until, performance.now() + JOIN.moreSeconds * 1000);
    }
    return explorer.goals.flatMap((goal) => linkOf(goal) ?? []);
  }

  /** Plays it once more from the spawn, without going back to any moment, and writes down the keys and turns. */
  private record(end: Link): readonly Tick[] | null {
    const { simulator, surfaces } = this.lab;
    const links: Link[] = [];
    for (let at: Link | null = end; at !== null && at.before !== null; at = at.before) links.unshift(at);
    const ticks: Tick[] = [];
    let moment = simulator.atSpawn(surfaces.slopes, 0);
    for (const { move, moment: was } of links) {
      const outcome = simulator.play(moment, move, move === null ? STAND : limitsOf(move, -Infinity), undefined, ticks);
      if (outcome.kind === 'failed') return null;
      ({ moment } = outcome);
      const [now, then] = [feetOf(moment), feetOf(was)];
      if (now.some((value, axis) => value !== then[axis])) return null;
    }
    return hasReached(simulator, moment, simulator.room.stages.length) ? ticks : null;
  }
}
