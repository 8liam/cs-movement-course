import type { Vec3 } from '@unsurf/cs-movement';
import type { Point } from '../../lib/geometry/geometry.types';
import type { Turn } from '../../lib/input/view-angles';
import { DEGREES_PER_COUNT } from '../../lib/input/view-angles.config';
import type { BuiltRoom } from '../../lib/map/map.types';
import { RunDriver, heldKeys } from '../../lib/replay/run-driver';
import { perSecond, tickRateOf } from '../../lib/room/tick-rate';
import { SPAWN_LIFT } from '../../lib/sandbox/sandbox.config';
import type { RunState } from '../../lib/sandbox/sandbox.types';
import { AT_REST, press, rest } from '../hand/fingers';
import type { Fingers } from '../hand/fingers';
import { Hand } from '../hand/hand';
import { Pilot } from '../hand/pilot';
import type { View } from '../hand/pilot';
import { ProBot } from '../hand/pro-bot';
import type { ProMove } from '../hand/pro-bot.types';
import type { RiddenSlope } from '../hand/slope-line';
import { bodyOf, copyBody } from './body';
import type { Body } from './body';

/** One tick of a hand, as a recorder takes it: keys as bits, and whole counts of the mouse. */
export interface Tick extends Turn {
  readonly keys: number;
}

/** A moment of a run that can be gone back to. */
export interface Moment {
  readonly body: Body;
  /** One tick earlier, with the keys for that tick. */
  readonly before: Body;
  readonly view: View;
  readonly run: Readonly<RunState>;
  readonly bot: ProBot;
  readonly fingers: Fingers;
}

/** Puts a player a little off, to see whether a move still works. */
export interface Nudge {
  readonly x: number;
  readonly z: number;
  /** Times the speed it had. */
  readonly speed: number;
}

export interface Limits {
  readonly seconds: number;
  /** Feet height at which a falling player has missed. */
  readonly lowest: number;
  /** Fastest the view may turn, in degrees per second. */
  readonly turnRate: number;
}

export type Outcome =
  | { readonly kind: 'ended'; readonly moment: Moment; readonly ticks: number }
  /** `at` is where it fell too low. */
  | { readonly kind: 'failed'; readonly at?: Readonly<Vec3>; readonly ticks: number };

/**
 * One player in one room that plays single moves, from any saved moment. It
 * goes through the same driver as a person and a replay. Going back to a moment
 * is only for the search: a finished run is played again from the spawn.
 */
export class Simulator {
  readonly room: BuiltRoom;
  /** How many there really are in a second. */
  readonly tickRate: number;
  private readonly driver: RunDriver;
  private readonly pilot: Pilot;
  private readonly dt: number;
  private readonly before: Body;
  private hasReset = false;

  constructor(room: BuiltRoom) {
    this.room = room;
    this.tickRate = perSecond(tickRateOf(room.definition));
    this.dt = 1 / this.tickRate;
    this.driver = new RunDriver({
      map: { rooms: [room] },
      unit: DEGREES_PER_COUNT,
      // The first one comes while the driver is still being made.
      events: { onPlace: ({ yaw, pitch }) => this.pilot?.place(yaw, pitch), onReset: () => (this.hasReset = true) },
    });
    this.pilot = new Pilot(this.driver, DEGREES_PER_COUNT);
    this.before = bodyOf(this.driver.sandbox.player);
  }

  /** At the spawn, before the first tick of a run. */
  atSpawn(slopes: readonly RiddenSlope[], handTime: number): Moment {
    const { sandbox } = this.driver;
    sandbox.reset('player');
    this.pilot.releaseKeys();
    copyBody(this.before, sandbox.player);
    return this.save(new ProBot(null, slopes, new Hand(handTime)), AT_REST);
  }

  /** Where a fall in this stage goes back to, with the clock running. */
  atStage(stage: number, slopes: readonly RiddenSlope[], handTime: number): Moment {
    const moment = this.atSpawn(slopes, handTime);
    const spawn = this.room.stages[stage - 1]?.spawn;
    if (spawn === undefined) return moment;
    const { at: [x, y, z], yaw, pitch } = spawn;
    const body = bodyOf(moment.body);
    for (const spot of [body.origin, body.prevPos, body.currPos]) Object.assign(spot, { x, y: y + SPAWN_LIFT, z });
    Object.assign(body, { yaw, pitch });
    body.kztPrestrafe.yaw = yaw;
    body.simpleKz.yaw = yaw;
    return { ...moment, body, before: body, view: { baseYaw: yaw, basePitch: pitch, yaw: 0, pitch: 0 }, run: { ...moment.run, phase: 'running', stage } };
  }

  /** Plays a move until it is over, or stands still for all of the time when there is none. `record` gets every tick. */
  play(from: Moment, move: ProMove | null, limits: Limits, nudge?: Nudge, record?: Tick[]): Outcome {
    const { driver, pilot, dt } = this;
    const { sandbox } = driver;
    const { player, run } = sandbox;
    const isForBooster = move?.kind === 'flight' && move.into === 'boost';
    this.recall(from);
    if (nudge !== undefined) {
      player.origin.x += nudge.x;
      player.origin.z += nudge.z;
      player.velocity.x *= nudge.speed;
      player.velocity.z *= nudge.speed;
    }
    let { fingers } = from;
    const bot = from.bot.goOn(move);
    this.hasReset = false;
    const most = Math.floor(limits.seconds * this.tickRate);
    const turnMost = limits.turnRate * dt;
    for (let tick = 1; tick <= most; tick++) {
      const { yaw, pitch } = player;
      const { ticks, stage } = run;
      bot.drive(pilot, dt);
      if (Math.abs(player.yaw - yaw) > turnMost || Math.abs(player.pitch - pitch) > turnMost) return { kind: 'failed', ticks: tick };
      fingers = press(player, fingers);
      copyBody(this.before, player);
      const keys = heldKeys(player);
      const turn = pilot.takeTurn();
      record?.push({ keys, ...turn });
      driver.step(keys);
      // The game put the player back, or the clock started over.
      if (this.hasReset || run.ticks < ticks) return { kind: 'failed', ticks: tick };
      fingers = rest(player, fingers, dt);
      const isAtGate = run.stage > stage && this.room.stages[stage]?.isWarp === true;
      if (run.phase === 'finished' || isAtGate || (move === null ? tick === most : isForBooster ? sandbox.isBoosted : bot.isOver(pilot))) return { kind: 'ended', moment: this.save(bot, fingers), ticks: tick };
      if (player.origin.y < limits.lowest && player.velocity.y < 0) {
        const { x, y, z } = player.origin;
        return { kind: 'failed', at: { x, y, z }, ticks: tick };
      }
    }
    return { kind: 'failed', ticks: most };
  }

  /** Stands still for a moment. Null when that is not possible here. */
  rest(from: Moment, limits: Limits): Moment | null {
    if (!from.body.onGround) return null;
    const outcome = this.play(from, null, limits);
    return outcome.kind === 'ended' && outcome.moment.body.onGround ? outcome.moment : null;
  }

  /**
   * Puts everything back. The library remembers the ramp a player is on, out of
   * reach: this forgets it and plays the tick again that touched it.
   */
  private recall({ body, before, view, run }: Moment): void {
    const { sandbox } = this.driver;
    const { player, run: clock } = sandbox;
    player.respawn();
    if (body.surfing) {
      copyBody(player, before);
      sandbox.tickBody(this.dt);
    }
    copyBody(player, body);
    this.pilot.recall(view);
    Object.assign(clock, run);
  }

  private save(bot: ProBot, fingers: Fingers): Moment {
    const { player, run } = this.driver.sandbox;
    return { body: bodyOf(player), before: bodyOf(this.before), view: this.pilot.save(), run: { ...run }, bot, fingers };
  }
}

export const feetOf = ({ body: { origin } }: Pick<Moment, 'body'>): Point => [origin.x, origin.y, origin.z];
export const speedOf = ({ body: { velocity } }: Moment): number => Math.hypot(velocity.x, velocity.z);
