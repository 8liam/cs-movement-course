import type { Point } from '../../lib/geometry/geometry.types';
import type { ProMove } from '../hand/pro-bot.types';
import type { Moves } from '../moves/moves';
import { Reach } from '../moves/reach';
import type { Random } from '../moves/random';
import { tidy } from '../moves/tidy';
import { vary } from '../moves/vary';
import { phaseOf } from '../surfaces/lifts';
import type { Surface, Surfaces } from '../surfaces/surfaces.types';
import { EXPLORE, LAND, STAND } from './explore.config';
import type { CostOf, Edge, Ground, Lesson, Lessons, Node, Stop } from './explore.types';
import { GOAL, LEAVING, lessonKey } from './lessons';
import { feetOf, speedOf } from './simulator';
import type { Limits, Moment, Simulator } from './simulator';
import { hasReached, lowestFor, placeOf, settleAt } from './where';
import type { Place } from './where';

/** The closest that a search came to somewhere new. */
export interface Miss {
  readonly from: Point;
  readonly to: Point;
  readonly missedBy: number;
}

function binOf(moment: Moment, { all }: Surfaces): string {
  const { side, height, heading, speed, phases } = EXPLORE.bin;
  const { origin, velocity } = moment.body;
  const fast = speedOf(moment);
  const way = fast < speed ? 0 : Math.atan2(velocity.z, velocity.x) / heading;
  return [...[origin.x / side, origin.y / height, origin.z / side, way, fast / speed].map(Math.round), ...phaseOf(all, moment.body.time, phases)].join();
}

/**
 * Finds out where a player can get to in one stage. It keeps many different
 * moments for each surface, and tries moves of a hand from them to every
 * surface that looks near enough. Every place gets its turn, new ones first.
 */
export class Explorer {
  readonly nodes = new Map<string, Node>();
  /** Surfaces that some move ended on. */
  readonly reached = new Set<number>();
  /** Every end of the stage that was found. */
  readonly goals: Stop[] = [];
  tries = 0;
  private readonly simulator: Simulator;
  private readonly surfaces: Surfaces;
  private readonly moves: Moves;
  private readonly reach: Reach;
  private readonly random: Random;
  private readonly stage: number;
  private readonly costOf: CostOf | null;
  private readonly taught: Lessons | null;

  constructor({ simulator, surfaces, moves, random, stage }: Ground, careful?: { readonly costOf?: CostOf; readonly taught: Lessons }) {
    this.costOf = careful?.costOf ?? null;
    this.taught = careful?.taught ?? null;
    this.simulator = simulator;
    this.surfaces = surfaces;
    this.moves = moves;
    this.reach = new Reach(surfaces);
    this.random = random;
    this.stage = stage;
  }

  /** Lands after the spawn. */
  begin(moment: Moment): Stop | null {
    const air: Stop = { moment, place: { key: 'spawn', group: 'spawn', surface: null, isAir: true }, by: null, cost: 0 };
    const move = settleAt(moment);
    const outcome = this.simulator.play(moment, move, LAND);
    if (outcome.kind === 'failed') return null;
    const stop = { moment: outcome.moment, place: placeOf(this.surfaces, outcome.moment, null), by: { move, from: air }, cost: 0 };
    this.keep(stop);
    return stop;
  }

  /** Goes on from a moment of another run. */
  beginAt(moment: Moment, place: Place): Stop {
    const stop: Stop = { moment, place, by: null, cost: 0 };
    this.keep(stop);
    return stop;
  }

  /** Where the closest try to get somewhere new began, and where it wanted to go. */
  closestMiss(): Miss | null {
    let best: Miss | null = null;
    for (const { edges } of this.nodes.values()) {
      for (const { to, misses } of edges.values()) {
        if (to === null || this.reached.has(to.id)) continue;
        for (const { from, missedBy } of misses) if (missedBy < (best?.missedBy ?? Infinity)) best = { from: feetOf(from.moment), to: to.middle, missedBy };
      }
    }
    return best ?? this.closestStop();
  }

  /** When no move even tried to get somewhere new: the place closest to the end of the stage. */
  private closestStop(): Miss | null {
    const goal = this.surfaces.all.find((surface) => surface.kind === 'goal' && surface.stage === this.stage);
    if (goal === undefined) return null;
    const to = goal.middle;
    let best: Miss | null = null;
    for (const { stops } of this.nodes.values()) {
      for (const { moment } of stops) {
        const from = feetOf(moment);
        const missedBy = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
        if (missedBy < (best?.missedBy ?? Infinity)) best = { from, to, missedBy };
      }
    }
    return best;
  }

  private isGoal({ moment }: Stop): boolean {
    return hasReached(this.simulator, moment, this.stage);
  }

  /** A few tries for one way out of a place. A stop that reaches the goal of the stage comes back. */
  step(): Stop | null {
    const choice = this.choose();
    if (choice === null) return null;
    for (let tried = 0; tried < EXPLORE.batch; tried++) {
      const found = this.attempt(choice.node, choice.edge);
      if (found !== null) return found;
    }
    return null;
  }

  private attempt(node: Node, edge: Edge): Stop | null {
    const { random } = this;
    edge.tries++;
    this.tries++;
    const lesson = this.chooseLesson(edge);
    if (this.taught !== null && random.chance(EXPLORE.careful.taught)) {
      const known = this.taught.get(lessonKey(node.place.key, edge.to));
      if (known !== undefined && known.length > 0) return this.learn(node, edge, this.chooseStop(node, edge.to), tidy(vary(random.pick(known), random, sizeOf(random))));
    }
    if (lesson !== null && edge.hits < EXPLORE.dig.until && edge.tries > EXPLORE.dig.after && random.chance(EXPLORE.dig.chance)) return this.dig(node, edge, lesson);
    const from = lesson !== null && random.chance(EXPLORE.same) ? lesson.from : this.chooseStop(node, edge.to);
    const rough = lesson === null ? this.fresh(node, edge, from) : vary(lesson.move, random, sizeOf(random));
    return rough === null ? null : this.learn(node, edge, from, tidy(rough));
  }

  private fresh({ place: { surface } }: Node, { to }: Edge, { moment }: Stop): ProMove | null {
    if (to !== null) return this.moves.to(moment, surface, to);
    return surface === null ? null : this.moves.leave(moment, surface);
  }

  /**
   * When nothing gets there, the moves before are to blame: too slow, too far
   * from the edge or the wrong way. Changes one to three of them and plays on.
   */
  private dig(node: Node, edge: Edge, { from, move }: Lesson): Stop | null {
    const { random } = this;
    const chain: Stop[] = [];
    let start = from;
    const depth = random.pick(EXPLORE.dig.depths);
    while (chain.length < depth && start.by !== null && start.by.from.by !== null) {
      chain.unshift(start);
      start = start.by.from;
    }
    const first = random.whole(0, chain.length);
    for (const [index, { by, place }] of chain.entries()) {
      if (by === null) return null;
      const isChanged = index === first || (index > first && random.chance(EXPLORE.dig.later));
      const next = by.move === null ? this.rested(start) : this.follow(start, tidy(isChanged ? vary(by.move, random, sizeOf(random)) : by.move), place);
      if (next === null) return null;
      if (this.isGoal(next)) return next;
      start = next;
    }
    const last = first === chain.length || random.chance(EXPLORE.dig.later) ? vary(move, random, sizeOf(random)) : move;
    return this.learn(node, edge, start, tidy(last));
  }

  /** Plays a move that has to end in the same place as before. */
  private follow(from: Stop, move: ProMove, place: Place): Stop | null {
    const lowest = place.isAir ? -Infinity : lowestFor(this.surfaces, from.moment, place.surface);
    const outcome = this.simulator.play(from.moment, move, limitsOf(move, lowest));
    if (outcome.kind === 'failed') return null;
    const stop = this.stopAt(outcome.moment, placeOf(this.surfaces, outcome.moment, from.place.surface, move.kind === 'flight'), move, from);
    if (!this.isAllowed(from.place, stop)) return null;
    if (this.isGoal(stop)) return stop;
    this.keep(stop);
    return stop.place.group === place.group ? stop : null;
  }

  /** The same place after standing still for a moment. */
  private rested(from: Stop): Stop | null {
    const { speed } = EXPLORE.rest;
    if (from.place.isAir || from.place.surface?.kind !== 'floor' || speedOf(from.moment) < speed) return null;
    const moment = this.simulator.rest(from.moment, STAND);
    if (moment === null || placeOf(this.surfaces, moment, null).key !== from.place.key) return null;
    const stop: Stop = { moment, place: from.place, by: { move: null, from }, cost: from.cost };
    this.keep(stop);
    return stop;
  }

  private learn(node: Node, edge: Edge, from: Stop, move: ProMove): Stop | null {
    const { random } = this;
    const { to } = edge;
    const outcome = this.simulator.play(from.moment, move, limitsOf(move, lowestFor(this.surfaces, from.moment, to)));
    if (outcome.kind === 'failed') {
      if (outcome.at !== undefined && to !== null) this.addMiss(edge, { from, move, missedBy: this.reach.missOf(to, [outcome.at.x, outcome.at.y, outcome.at.z]) });
      return null;
    }
    const place = placeOf(this.surfaces, outcome.moment, node.place.surface, move.kind === 'flight');
    const stop = this.stopAt(outcome.moment, place, move, from);
    if (!this.isAllowed(from.place, stop)) return null;
    if (this.isGoal(stop)) {
      this.addWork(edge, { from, move, missedBy: 0 }, stop, GOAL);
      this.goals.push(stop);
      return stop;
    }
    this.keep(stop);
    if (random.chance(EXPLORE.rest.chance)) this.rested(stop);
    const reached = to === null ? edge : (node.edges.get(place.surface?.id ?? LEAVING) ?? null);
    if (reached !== null && (to === null || !place.isAir)) this.addWork(reached, { from, move, missedBy: 0 }, stop, place.key);
    return null;
  }

  /** With a route, a move that ends beside it does not count, however good that place is. */
  private isAllowed(from: Place, stop: Stop): boolean {
    const { taught } = this;
    if (taught === null || this.costOf !== null) return true;
    if (this.isGoal(stop)) return this.surfaces.all.some((surface) => surface.kind === 'goal' && taught.has(lessonKey(from.key, surface)));
    const { place: to } = stop;
    return to.isAir || to.surface === null || from.surface === null || taught.has(lessonKey(from.key, to.surface));
  }

  private addWork(edge: Edge, lesson: Lesson, stop: Stop, end: string): void {
    edge.hits++;
    edge.ends.add(end);
    edge.cost = Math.min(edge.cost, stop.cost - lesson.from.cost);
    if (edge.works.length < EXPLORE.lessons.works) edge.works.push(lesson);
    else edge.works[this.random.whole(0, edge.works.length - 1)] = lesson;
  }

  private addMiss(edge: Edge, lesson: Lesson): void {
    edge.closest = Math.min(edge.closest, lesson.missedBy);
    edge.misses.push(lesson);
    if (edge.misses.length > 2 * EXPLORE.lessons.misses) edge.misses = edge.misses.toSorted((a, b) => a.missedBy - b.missedBy).slice(0, EXPLORE.lessons.misses);
  }

  private stopAt(moment: Moment, place: Place, move: ProMove, from: Stop): Stop {
    const stop: Stop = { moment, place, by: { move, from }, cost: from.cost + 1 };
    return this.costOf === null ? stop : { ...stop, cost: from.cost + this.costOf(from, move, stop) };
  }

  private keep(stop: Stop): void {
    const { key, surface, isAir } = stop.place;
    if (surface !== null && !isAir) this.reached.add(surface.id);
    let node = this.nodes.get(key);
    if (node === undefined) {
      node = { place: stop.place, bins: new Map(), stops: [], edges: new Map(), found: 0, seen: 0 };
      this.nodes.set(key, node);
    }
    const bin = binOf(stop.moment, this.surfaces);
    const rival = node.bins.get(bin);
    if (rival !== undefined && rival.cost <= stop.cost) return;
    node.bins.set(bin, stop);
    if (rival !== undefined) node.stops[node.stops.indexOf(rival)] = stop;
    else if (node.stops.length < EXPLORE.most) node.stops.push(stop);
    else {
      const index = this.random.whole(0, node.stops.length - 1);
      const old = node.stops[index];
      if (old !== undefined) node.bins.delete(binOf(old.moment, this.surfaces));
      node.stops[index] = stop;
    }
    node.found++;
  }

  /**
   * Every way out of every place takes part in a draw. One that was tried less
   * has better chances, and so has one to somewhere that nobody has been yet.
   */
  private choose(): { readonly node: Node; readonly edge: Edge } | null {
    const { random } = this;
    let best: { readonly node: Node; readonly edge: Edge } | null = null;
    let most = -Infinity;
    for (const node of this.nodes.values()) {
      this.lookAround(node);
      for (const edge of node.edges.values()) {
        const turn = Math.log(random.next()) * ((1 + edge.tries / EXPLORE.patience) / this.worthOf(edge));
        if (turn > most) [best, most] = [{ node, edge }, turn];
      }
    }
    return best;
  }

  private worthOf({ to, hope, hits, closest, tries, use }: Edge): number {
    if (this.costOf !== null) return use;
    const isNew = to !== null && !this.reached.has(to.id);
    if (isNew) return hope * (tries < EXPLORE.patience ? 1 : EXPLORE.near / (EXPLORE.near + closest) + EXPLORE.least);
    return hits > EXPLORE.enough ? EXPLORE.known / 2 : EXPLORE.known;
  }

  /** Which surfaces might be reached from here. New moments may see further. */
  private lookAround(node: Node): void {
    const isLeaving = !node.place.isAir && (node.place.surface?.kind === 'ladder' || node.place.surface?.kind === 'slope');
    if (isLeaving) {
      if (!node.edges.has(LEAVING)) node.edges.set(LEAVING, newEdge(null, 1));
      return;
    }
    // Looking costs as much as many tries, so it waits until there is something new to see.
    if (node.seen > 0 && node.found < node.seen * EXPLORE.lookAgain) return;
    const first = node.seen;
    node.seen = node.found;
    const probes = [...node.stops.slice(first), ...Array.from({ length: EXPLORE.probes }, () => this.random.pick(node.stops))].slice(-EXPLORE.probes);
    for (const to of this.surfaces.all) {
      if (to.kind === 'goal' && to.stage !== this.stage) continue;
      if (to.kind === 'booster' && to === node.place.surface) continue;
      if (this.taught !== null && !this.taught.has(lessonKey(node.place.key, to))) continue;
      // A run went this way, so there is hope even where it does not look like it.
      const least = this.taught === null ? 0 : EXPLORE.careful.hope;
      const hope = Math.max(least, ...probes.map(({ moment }) => this.reach.hopeOf(moment, node.place.surface, to)));
      const known = node.edges.get(to.id);
      if (known !== undefined) known.hope = Math.max(known.hope, hope);
      else if (hope > 0) node.edges.set(to.id, newEdge(to, hope));
    }
  }

  private chooseLesson({ works, misses }: Edge): Lesson | null {
    if (!this.random.chance(EXPLORE.learn)) return null;
    if (works.length > 0) return this.random.pick(works);
    return misses.length > 0 ? this.random.pick(misses) : null;
  }

  /** Half the time the one that looks best for this way out, of a few. */
  private chooseStop({ stops, place }: Node, to: Surface | null): Stop {
    const { random } = this;
    const one = random.pick(stops);
    if (this.costOf !== null) return Array.from({ length: random.whole(0, EXPLORE.careful.of) }, () => random.pick(stops)).reduce((a, b) => (b.cost < a.cost ? b : a), one);
    if (to === null || random.chance(EXPLORE.any)) return one;
    const others = [one, random.pick(stops), random.pick(stops), random.pick(stops)];
    return others.map((stop) => ({ stop, hope: this.reach.hopeOf(stop.moment, place.surface, to) + EXPLORE.fast * speedOf(stop.moment) * random.next() })).reduce((a, b) => (b.hope > a.hope ? b : a)).stop;
  }
}

const newEdge = (to: Surface | null, hope: number): Edge => ({ to, hope, tries: 0, hits: 0, closest: Infinity, works: [], misses: [], ends: new Set(), cost: Infinity, use: 1 });

/** How long a move may take. */
export const limitsOf = ({ kind }: ProMove, lowest: number): Limits => ({ seconds: kind === 'flight' ? EXPLORE.seconds.flight : EXPLORE.seconds.ride, lowest, turnRate: EXPLORE.turnRate });

/** How much a move changes: mostly a little. */
export const sizeOf = (random: Random): number => random.between(...EXPLORE.change.size) ** EXPLORE.change.power;

/** The moves from the first moment to this one. */
export function movesTo(stop: Stop): Stop[] {
  const stops: Stop[] = [];
  for (let at: Stop | null = stop; at !== null && at.by !== null; at = at.by.from) stops.unshift(at);
  return stops;
}
