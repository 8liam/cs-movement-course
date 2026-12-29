import { AIR_SPEED_CAP, airAccelerate, cos, length2D, sin, vec3 } from '@unsurf/cs-movement';
import type { PlayerController } from '@unsurf/cs-movement';
import { HALF_TURN } from '../geometry/geometry.config';
import { HOP_WINDOW } from '../sandbox/sandbox.config';
import { BUMP, SPEED_NOISE, TURN_MEMORY } from './strafe-trainer.config';
import type { Gains, JumpStrafes, Strafe, StrafeSide, Unmeasured } from './strafe-trainer.types';

const NO_GAINS: Readonly<Gains> = { ticks: 0, gainTicks: 0, gained: 0, lost: 0, net: 0, possible: 0 };

/** The speed after a tick in which the view was as good as it can be. */
export function bestSpeed(speed: number, acceleration: number): number {
  // The part of the speed that already goes where the keys point. The most is gained with this much of it.
  const along = Math.min(speed, Math.max(0, AIR_SPEED_CAP - acceleration));
  const added = Math.min(acceleration, AIR_SPEED_CAP - along);
  return Math.sqrt(speed * speed + 2 * added * along + added * added);
}

function add(to: Gains, change: number): void {
  to.ticks++;
  if (change > SPEED_NOISE) {
    to.gainTicks++;
    to.gained += change;
  } else if (change < -SPEED_NOISE) to.lost -= change;
}

/** The share of ticks in the air that gained speed, 0 to 1. */
export function syncOf({ ticks, gainTicks }: Gains): number {
  return ticks === 0 ? 0 : gainTicks / ticks;
}

/** How much of the possible speed was gained, 0 to 1. */
export function shareOf({ net, possible }: Gains): number {
  return possible === 0 ? 0 : Math.min(1, Math.max(0, net / possible));
}

/**
 * Measures the strafes of every jump. It watches the player before and after each tick and changes nothing. A jump
 * is what the `JumpTracker` counts as one: from the ground to the ground, without a ramp, a ladder or water.
 */
export class StrafeTrainer {
  /** The jump that goes on now, or that landed last. Null after anything else. */
  jump: JumpStrafes | null = null;
  /** The last one that landed. */
  landed: JumpStrafes | null = null;
  unmeasured: Unmeasured | null = null;
  private isJumping = false;
  private isPlaced = true;
  private wasOnGround = false;
  private isSoon = false;
  private surfaceFriction = 1;
  /** The view after the last tick. The next one can have turned already when `beforeTick` is called. */
  private lastYaw: number | null = null;
  /** The way of the last turn, and the ticks since then. */
  private turned: StrafeSide | null = null;
  private still = 0;
  private readonly before = vec3();
  private readonly wish = vec3();
  private readonly tried = vec3();

  /** The player was put somewhere, or it is another player. The jump is over, and is none. */
  place(): void {
    this.isPlaced = true;
    this.isJumping = false;
    this.jump = null;
    this.lastYaw = null;
    this.turned = null;
  }

  /** Nothing is known any more. */
  clear(): void {
    this.place();
    this.landed = null;
    this.unmeasured = null;
  }

  beforeTick(player: PlayerController): void {
    this.isPlaced = false;
    this.wasOnGround = player.onGround;
    this.isSoon = player.hasJumpedBefore && player.groundTicksSinceLanding < HOP_WINDOW * player.settings.tickRate;
    this.surfaceFriction = player.surfaceFriction;
    this.before.x = player.velocity.x;
    this.before.z = player.velocity.z;
  }

  afterTick(player: PlayerController): void {
    // A tick that put the player somewhere says nothing about a hand.
    if (this.isPlaced) return;
    const turn = this.lastYaw === null ? 0 : player.yaw - this.lastYaw;
    this.lastYaw = player.yaw;
    if (turn !== 0) {
      this.turned = turn > 0 ? 'left' : 'right';
      this.still = 0;
    } else if (++this.still > TURN_MEMORY * player.settings.tickRate) this.turned = null;
    this.unmeasured = player.onLadder ? 'ladder' : player.waterLevel > 0 ? 'water' : player.surfing ? 'surf' : null;
    if (this.wasOnGround) {
      if (!player.onGround && player.velocity.y > 0 && !player.onLadder) this.start(player);
      return;
    }
    if (!this.isJumping) return;
    if (this.unmeasured !== null) {
      this.isJumping = false;
      this.jump = null;
      return;
    }
    this.measure(player, turn !== 0);
    if (!player.onGround) return;
    this.isJumping = false;
    this.landed = this.jump;
  }

  private start({ velocity }: PlayerController): void {
    this.isJumping = true;
    this.turned = null;
    this.jump = {
      ...NO_GAINS,
      strafes: [],
      isHop: this.isSoon,
      pre: length2D(this.before),
      takeoff: length2D(velocity),
      wasted: { slow: 0, fast: 0, 'wrong-left': 0, 'wrong-right': 0, forward: 0, back: 0, both: 0, none: 0 },
    };
  }

  private measure(player: PlayerController, isTurning: boolean): void {
    const { jump } = this;
    if (jump === null) return;
    const { forward, back, left, right } = player.input;
    const ahead = Number(forward) - Number(back);
    const aside = Number(right) - Number(left);
    const side = aside === 0 ? null : aside < 0 ? 'left' : 'right';
    if (isTurning && side !== null && jump.strafes.at(-1)?.side !== side) jump.strafes.push({ side, ...NO_GAINS });
    const strafe: Strafe | undefined = jump.strafes.at(-1);

    const speed = length2D(this.before);
    const change = player.horizontalSpeed - speed;
    add(jump, change);
    if (strafe !== undefined) add(strafe, change);

    const given = this.changeWith(player, ahead, aside);
    if (Math.abs(given - change) > BUMP) return;
    const acceleration = this.accelerationOf(player);
    const possible = bestSpeed(speed, acceleration) - speed;
    for (const gains of strafe === undefined ? [jump] : [jump, strafe]) {
      gains.net += change;
      gains.possible += possible;
    }
    this.blame(player, { ahead, aside, side, wasted: possible - change, change, acceleration });
  }

  /** Puts the speed that this tick did not gain down to what stood in the way. */
  private blame(
    player: PlayerController,
    { ahead, aside, side, wasted, change, acceleration }: { ahead: number; aside: number; side: StrafeSide | null; wasted: number; change: number; acceleration: number },
  ): void {
    const { jump } = this;
    if (jump === null) return;
    const total = jump.wasted;
    if (side === null) {
      total[player.input.left && player.input.right ? 'both' : 'none'] += wasted;
      return;
    }
    let rest = wasted;
    let along = this.alongWith(player, ahead, aside);
    if (ahead !== 0) {
      const without = this.changeWith(player, 0, aside) - change;
      if (without > 0) {
        total[ahead > 0 ? 'forward' : 'back'] += without;
        rest -= without;
        along = this.alongWith(player, 0, aside);
      }
    }
    // With more of the speed along the keys than is best, the view is behind. With less, it is too far ahead.
    if (along < Math.max(0, AIR_SPEED_CAP - acceleration)) total.fast += rest;
    else if (this.turned === null || this.turned === side) total.slow += rest;
    else total[side === 'left' ? 'wrong-left' : 'wrong-right'] += rest;
  }

  private accelerationOf({ maxSpeed, settings: { airAccelerate: strength, tickRate } }: PlayerController): number {
    return (strength * maxSpeed * this.surfaceFriction) / tickRate;
  }

  /** The way that these keys push, in `wish`. False for none. As the physics does it. */
  private aim({ yaw }: PlayerController, ahead: number, aside: number): boolean {
    const length = Math.sqrt(ahead * ahead + aside * aside);
    if (length === 0) return false;
    const angle = (yaw * Math.PI) / HALF_TURN;
    this.wish.x = (cos(angle) * aside - sin(angle) * ahead) / length;
    this.wish.z = (-sin(angle) * aside - cos(angle) * ahead) / length;
    return true;
  }

  /** The part of the speed before the tick that goes where these keys push. */
  private alongWith(player: PlayerController, ahead: number, aside: number): number {
    this.aim(player, ahead, aside);
    return this.before.x * this.wish.x + this.before.z * this.wish.z;
  }

  /** What these keys would have done to the speed in this tick, in free air. */
  private changeWith(player: PlayerController, ahead: number, aside: number): number {
    if (!this.aim(player, ahead, aside)) return 0;
    const { airAccelerate: strength, tickRate } = player.settings;
    this.tried.x = this.before.x;
    this.tried.z = this.before.z;
    airAccelerate(this.tried, this.wish, player.maxSpeed, strength, 1 / tickRate, undefined, this.surfaceFriction);
    return length2D(this.tried) - length2D(this.before);
  }
}
