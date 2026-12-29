import { clamp } from '../../utils/clamp';
import type { Climb, Flight, Prestrafe, ProMove, Slide, Swim } from '../hand/pro-bot.types';
import type { Spot } from '../hand/steering';
import { proposeLean } from './propose';
import { CHANGE } from './propose.config';
import type { Random } from './random';

/** Changes some numbers a little and leaves the others alone. */
class Changer {
  private readonly random: Random;
  private readonly size: number;
  private readonly part: number;

  constructor(random: Random, size: number) {
    this.random = random;
    this.size = size;
    this.part = random.between(...CHANGE.part);
  }

  near(value: number, by: number, least = -Infinity): number {
    return this.random.chance(this.part) ? Math.max(least, value + this.random.normal(by * this.size)) : value;
  }

  spot([x, z]: Spot): Spot {
    return [this.near(x, CHANGE.spot), this.near(z, CHANGE.spot)];
  }

  turnSeconds(value: number): number {
    return this.near(value, CHANGE.turn.by, CHANGE.turn.least);
  }

  climb(move: Climb): Climb {
    const { angle, pitch: [lowest, highest], jumpAt } = CHANGE.climb;
    return {
      ...move,
      yaw: this.near(move.yaw, angle),
      pitch: clamp(this.near(move.pitch, angle), lowest, highest),
      turnSeconds: this.turnSeconds(move.turnSeconds),
      ...(move.jumpAt === undefined ? {} : { jumpAt: this.near(move.jumpAt, jumpAt) }),
    };
  }

  slide(move: Slide): Slide {
    const line = move.line
      .map(({ at, width }) => ({ at: Math.min(1, this.near(at, CHANGE.line.at, 0)), width: this.near(width, CHANGE.line.width) }))
      .toSorted((a, b) => a.at - b.at);
    return { ...move, line, ...(move.leave === undefined ? {} : { leave: Math.min(1, this.near(move.leave, CHANGE.leave.by, CHANGE.leave.least)) }) };
  }

  swim(move: Swim): Swim {
    const { spot, height } = CHANGE;
    return {
      ...move,
      through: move.through.map(([x, y, z]) => [this.near(x, spot), this.near(y, height), this.near(z, spot)]),
      turnSeconds: this.turnSeconds(move.turnSeconds),
    };
  }

  flight(move: Flight): Flight {
    const { runTo, lean, steer, prestrafe, tuck, reach, pitch, glide, land, strafes, into } = move;
    const { strafe } = CHANGE;
    return {
      kind: 'flight',
      ...(prestrafe === undefined ? {} : { prestrafe: this.prestrafe(prestrafe) }),
      ...(runTo === undefined ? {} : this.run(runTo, lean)),
      land: this.spot(land),
      strafes: strafes.map(({ seconds, past }) => ({ seconds: this.near(seconds, strafe.seconds, strafe.least), past: this.near(past, strafe.past) })),
      ...this.steer(steer, into),
      ...(tuck === undefined ? {} : { tuck: this.near(tuck, CHANGE.tuck.by, CHANGE.tuck.least) }),
      ...(reach === undefined ? {} : { reach: this.near(reach, CHANGE.reach.by, CHANGE.reach.least) }),
      ...(pitch === undefined ? {} : { pitch: this.near(pitch, CHANGE.pitch) }),
      ...(glide === undefined ? {} : { glide }),
      into,
    };
  }

  private prestrafe({ side, from, to, wait, seconds }: Prestrafe): Prestrafe {
    const { angle, wait: waits, seconds: turns } = CHANGE.prestrafe;
    return { side, from: this.near(from, angle), to: this.near(to, angle), wait: this.near(wait, waits.by, waits.least), seconds: this.near(seconds, turns.by, turns.least) };
  }

  private run(runTo: Spot, lean: Flight['lean']): Pick<Flight, 'runTo' | 'lean'> {
    const to = this.spot(runTo);
    if (this.random.chance(CHANGE.otherRun)) return lean === undefined ? { runTo: to, lean: proposeLean(this.random) } : { runTo: to };
    return lean === undefined ? { runTo: to } : { runTo: to, lean: { ...lean, angle: this.near(lean.angle, CHANGE.lean) } };
  }

  private steer(steer: number | undefined, into: Flight['into']): Pick<Flight, 'steer'> {
    const { chance, by, least, most } = CHANGE.steer;
    if (into === 'slide' && this.random.chance(chance)) return { steer: clamp((steer ?? 0) + this.random.normal(by * this.size), least, most) };
    return steer === undefined ? {} : { steer };
  }
}

/** The same move with some of its numbers a little different. A size of 1 changes a lot. */
export function vary(move: ProMove, random: Random, size: number): ProMove {
  const changer = new Changer(random, size);
  switch (move.kind) {
    case 'climb':
      return changer.climb(move);
    case 'slide':
      return changer.slide(move);
    case 'swim':
      return changer.swim(move);
    case 'flight':
      return changer.flight(move);
    case 'wait':
      return { ...move, seconds: changer.near(move.seconds, CHANGE.wait.by, CHANGE.wait.least) };
  }
  return move satisfies never;
}
