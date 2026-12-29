import { HULL_HALF_WIDTH, WATER_LEVEL } from '@unsurf/cs-movement';
import type { Point } from '../../lib/geometry/geometry.types';
import type { Prestrafe as PrestrafeRule } from '../../lib/room/room.types';
import { clamp } from '../../utils/clamp';
import type { Catch, Climb, Flight, ProMove, Slide, Swim, Wait } from '../hand/pro-bot.types';
import { DEGREES_TO_RADIANS, yawOf } from '../hand/steering';
import type { Spot } from '../hand/steering';
import { feetOf, speedOf } from '../search/simulator';
import type { Moment } from '../search/simulator';
import { isOver } from '../surfaces/flat';
import { floorAt } from '../surfaces/lifts';
import { feetOnSlope } from '../surfaces/surfaces';
import type { Floor, Surface, Surfaces } from '../surfaces/surfaces.types';
import { JUMP_SPEED, TRIES, TURNS_ARE_FASTER } from './moves.config';
import { proposeLean, proposeLine, proposePrestrafe, proposeSpin, proposeStrafes } from './propose';
import type { Random } from './random';
import { airTime, flatDistance } from './reach';

const CATCHES = { floor: 'ground', goal: 'ground', slope: 'slide', ladder: 'ladder', water: 'water', booster: 'boost', platform: 'ground' } as const satisfies Record<Surface['kind'], Catch>;

/** What there is of a floor for whoever is on it. */
type Standing = Pick<Floor, 'tiles' | 'spots' | 'middle'>;

/** Thinks of moves that might lead from a moment to a surface. It knows the kinds of surfaces and nothing about the map. */
export class Moves {
  private readonly surfaces: Surfaces;
  private readonly random: Random;
  private readonly rule: PrestrafeRule;
  private readonly hasWater: boolean;
  private readonly hasPlatforms: boolean;

  constructor(surfaces: Surfaces, random: Random, rule: PrestrafeRule) {
    this.surfaces = surfaces;
    this.random = random;
    this.rule = rule;
    this.hasWater = surfaces.all.some(({ kind }) => kind === 'water');
    this.hasPlatforms = surfaces.all.some(({ kind }) => kind === 'platform');
  }

  /** Off a ladder or along a slope. Null for a player who is on neither. */
  leave(moment: Moment, from: Surface): ProMove | null {
    if (moment.body.onLadder && from.kind === 'ladder') return this.climb(moment, from.max[1]);
    if (from.kind === 'slope') return this.slide(moment, from.ways);
    return null;
  }

  to(moment: Moment, from: Surface | null, to: Surface): ProMove {
    if (moment.body.waterLevel >= WATER_LEVEL.Waist && from?.kind === 'water') return this.swim(moment, from.max[1], to);
    if (this.hasPlatforms && from === to && moment.body.onGround && this.random.chance(TRIES.wait.chance)) return this.wait();
    return this.fly(moment, from, to);
  }

  /** Until a platform is somewhere else. */
  private wait(): Wait {
    return { kind: 'wait', seconds: this.random.between(...TRIES.wait.seconds) };
  }

  /** Somewhere on a surface that a player could end up, as feet. Often one of the nearer ones. */
  private spotOn(to: Surface | Standing, near: Point): Point {
    const { random } = this;
    let best = this.anySpot(to);
    if (!random.chance(TRIES.near.chance)) return best;
    for (let tried = random.whole(1, TRIES.near.of); tried > 0; tried--) {
      const other = this.anySpot(to);
      if (flatDistance(other, near) < flatDistance(best, near)) best = other;
    }
    return best;
  }

  private anySpot(to: Surface | Standing): Point {
    const { random } = this;
    if (!('kind' in to) || to.kind === 'floor' || to.kind === 'ladder' || to.kind === 'platform') return to.spots.length === 0 ? to.middle : random.pick(to.spots);
    if (to.kind === 'slope') {
      const { at, width } = random.pick(to.spots);
      const slope = this.surfaces.slopes[to.ways[0]];
      return slope === undefined ? to.middle : feetOnSlope(slope, at, width);
    }
    const height = to.kind === 'water' ? to.max[1] : random.between(to.min[1], to.max[1]);
    return [random.between(to.min[0], to.max[0]), height, random.between(to.min[2], to.max[2])];
  }

  private fly(moment: Moment, from: Surface | null, to: Surface): Flight {
    const { random } = this;
    const { onGround, velocity } = moment.body;
    const feet = feetOf(moment);
    const { time } = moment.body;
    // A platform goes on while the player is on the way to it.
    const land = this.spotOn(to.kind === 'platform' ? floorAt(to, time + random.between(...TRIES.ahead)) : to, feet);
    const ground = from?.kind === 'platform' ? floorAt(from, time) : from?.kind === 'floor' ? from : null;
    const run = onGround && ground !== null && random.chance(TRIES.run) ? this.runUp(feet, ground, land) : {};
    const start: Point = run.runTo === undefined ? feet : [run.runTo[0], feet[1], run.runTo[1]];
    const speed = Math.max(TRIES.slowest, speedOf(moment));
    const falling = airTime(land[1] - feet[1], onGround ? JUMP_SPEED : velocity.y);
    // A ramp or a gate may be met long before a fall would end.
    const seconds = clamp(to.kind === 'floor' || to.kind === 'platform' ? falling : Math.min(falling, flatDistance(land, start) / speed), ...TRIES.flight) * random.between(...TRIES.hurry);
    const bend = random.pick(TRIES.bends);
    const strafes = bend >= TRIES.spinFrom && random.chance(TRIES.spin) ? proposeSpin(seconds, random) : proposeStrafes(seconds, bend, random);
    const { chance, by } = TRIES.around;
    const aim: Spot = random.chance(chance) ? [land[0] + random.between(-by, by), land[2] + random.between(-by, by)] : [land[0], land[2]];
    const flight: Flight = { kind: 'flight', ...run, land: aim, strafes, into: CATCHES[to.kind] };
    if (to.kind === 'ladder') return { ...flight, ...this.tuck(seconds), reach: seconds * random.between(...TRIES.grab.reach), pitch: random.between(...TRIES.grab.pitch) };
    const glide = this.hasWater && random.chance(TRIES.glide) ? { glide: true } : {};
    return to.kind === 'slope' ? { ...flight, ...glide } : { ...flight, ...this.tuck(seconds), ...glide };
  }

  private tuck(seconds: number): Pick<Flight, 'tuck'> {
    const { random } = this;
    const { chance, early, first, from, to } = TRIES.tuck;
    return random.chance(chance) ? { tuck: random.between(random.chance(early) ? first : seconds * from, seconds * to) } : {};
  }

  /** Runs to somewhere on the same floor, mostly to its edge on the way to the landing spot. */
  private runUp(feet: Point, from: Standing, land: Point): Pick<Flight, 'runTo' | 'lean' | 'prestrafe'> {
    const { random } = this;
    const near = this.spotOn(from, random.chance(TRIES.runNear) ? land : feet);
    const { chance, over } = TRIES.edge;
    const runTo: Spot = random.chance(chance) ? edgeToward(from, near, land, random.between(...over)) : [near[0], near[2]];
    if (Math.hypot(runTo[0] - feet[0], runTo[1] - feet[2]) > TRIES.longestRun) return {};
    if (TURNS_ARE_FASTER[this.rule] && random.chance(TRIES.prestrafe)) return { runTo, prestrafe: proposePrestrafe(random) };
    return random.chance(TRIES.lean) ? { runTo, lean: proposeLean(random) } : { runTo };
  }

  private climb({ body: { ladderNormal, origin } }: Moment, top: number): Climb {
    const { random } = this;
    const { jump, yaw, pitch, turn } = TRIES.climb;
    const side = random.side();
    return {
      kind: 'climb',
      yaw: yawOf(-ladderNormal.x, -ladderNormal.z) + random.between(...yaw) * (side === 'right' ? 1 : -1),
      pitch: random.between(...pitch),
      side,
      turnSeconds: random.between(...turn),
      ...(random.chance(jump) ? { jumpAt: random.between(Math.min(origin.y, top), top) } : {}),
    };
  }

  /** Which way a player rides is the way they already go. */
  private slide(moment: Moment, [ahead, back]: readonly [number, number]): Slide {
    const { random } = this;
    const { velocity } = moment.body;
    const [x, y, z] = feetOf(moment);
    const line = this.surfaces.slopes[ahead]?.line;
    const yaw = (line?.yawAt(line.locate(x, y, z).at) ?? 0) * DEGREES_TO_RADIANS;
    const slope = -Math.sin(yaw) * velocity.x - Math.cos(yaw) * velocity.z >= 0 ? ahead : back;
    const ridden = this.surfaces.slopes[slope]?.line;
    const width = this.surfaces.widths[slope] ?? 0;
    const here = ridden?.locate(x, y, z).at ?? 0;
    // The part of the slope that is still ahead.
    const rest = Math.max(0, 1 - here);
    const { leave, over } = TRIES;
    if (random.chance(over.chance)) {
      const at = here + rest * random.between(leave.from, 1);
      const out = Math.max(0, at - random.between(over.from, over.to) / (ridden?.length ?? 1));
      const points = [{ at: here, width: random.between(0, width) }, { at: out, width: random.between(0, width) }, { at, width: -random.between(0, over.past) }];
      return { kind: 'slide', slope, line: points.toSorted((a, b) => a.at - b.at), leave: at };
    }
    const points = proposeLine(0, width, random).map((point) => ({ ...point, at: here + rest * point.at }));
    return { kind: 'slide', slope, line: points, ...(random.chance(leave.chance) ? { leave: here + rest * random.between(leave.from, leave.to) } : {}) };
  }

  private swim(moment: Moment, surface: number, to: Surface): Swim {
    const { random } = this;
    const { spread, above, deepest, under, part: parts, shallow, detour, rise, turn } = TRIES.swim;
    const feet = feetOf(moment);
    const land = this.spotOn(to, feet);
    const near = (value: number): number => value + random.between(-spread, spread);
    const part = random.between(...parts);
    const height = random.chance(shallow) ? near(surface - under) : random.between(surface - deepest, surface);
    const through: Point[] = [
      [near(feet[0] + (land[0] - feet[0]) * part), height, near(feet[2] + (land[2] - feet[2]) * part)],
      [near(land[0]), near(land[1] + above), near(land[2])],
    ];
    if (random.chance(detour)) through.unshift([near(feet[0]), random.between(feet[1], surface), near(feet[2])]);
    return { kind: 'swim', through, turnSeconds: random.between(...turn), ...(random.chance(rise) ? { riseFrom: random.whole(0, through.length - 1) } : {}) };
  }
}

/** From a spot on a floor toward a target until only this much of the hull is over the edge. */
function edgeToward({ tiles }: Standing, [x, , z]: Point, [toX, , toZ]: Point, over: number): Spot {
  const way = Math.max(1, Math.hypot(toX - x, toZ - z));
  const [alongX, alongZ] = [(toX - x) / way, (toZ - z) / way];
  let far = 0;
  while (far < TRIES.longestRun && tiles.some(({ corners }) => isOver(corners, x + alongX * far, z + alongZ * far, 1))) far += TRIES.edge.step;
  // The middle of the hull is at the edge now.
  const beyond = Math.max(0, far + clamp(over, -HULL_HALF_WIDTH, HULL_HALF_WIDTH));
  return [x + alongX * beyond, z + alongZ * beyond];
}
