import { GRAVITY, WATER_LEVEL } from '@unsurf/cs-movement';
import { clamp } from '../../utils/clamp';
import { Hand } from './hand';
import type { Pilot } from './pilot';
import {
  AIR_PUSH,
  DIAGONAL,
  JUMP_HOLD,
  KEY_GAPS,
  LEAN_FROM_SPEED,
  MOST_OFF,
  NEAR,
  RUN_CORRECTION,
  SHORTEST_PRESS,
  SLIDE_HAND,
  SLOPE_CLEARANCE,
  SWIM,
  TILT,
  TURNED_BY_GAME,
} from './pro-bot.config';
import type { Climb, Flight, LinePoint, Prestrafe, ProMove, Slide, Swim, Wait } from './pro-bot.types';
import type { RiddenSlope } from './slope-line';
import { RADIANS_TO_DEGREES, distanceTo, turnBetween, yawOf, yawTo } from './steering';
import type { Spot } from './steering';

type StrafeKey = 'left' | 'right';

/** Where a line along a slope wants the player to be. */
function widthAt(line: readonly LinePoint[], at: number): number {
  const next = line.findIndex((point) => point.at > at);
  const to = line[next === -1 ? line.length - 1 : next];
  const from = line[next - 1];
  if (to === undefined) return 0;
  if (from === undefined || to.at <= from.at) return to.width;
  return from.width + ((to.width - from.width) * (at - from.at)) / (to.at - from.at);
}

/**
 * Plays one move the way a person would. The view moves in sweeps of a hand, a
 * strafe key is held for a whole sweep, and every sweep aims again from where
 * the player really is. A search only decides when and how far.
 */
export class ProBot {
  /** Null stands still. */
  private readonly move: ProMove | null;
  private readonly slopes: readonly RiddenSlope[];
  private readonly hand: Hand;
  /** The yaw it left the view at. */
  private lookedAt: number | null = null;
  private hasBegun = false;
  private isAway = false;
  private runFrom: Spot | null = null;
  private sinceTakeoff = 0;
  private strafe = -1;
  private strafeLeft = 0;
  private sinceStrafe = 0;
  private strafeCount = 0;
  private isTurningLeft = false;
  private pressed: StrafeKey | null = null;
  private sincePress = 0;
  private bearing = 0;
  private untilCorrection = 0;
  /** Which spot a swimmer is on the way to. */
  private leg = 0;
  /** Seconds into a prestrafe. */
  private ran = 0;
  private waited = 0;

  constructor(move: ProMove | null, slopes: readonly RiddenSlope[], hand: Hand) {
    this.move = move;
    this.slopes = slopes;
    this.hand = hand;
  }

  /**
   * A copy that has just ended a move and goes on with another one. A search
   * tries thousands of moves from the same moment.
   */
  goOn(move: ProMove | null): ProBot {
    const copy = new ProBot(move, this.slopes, this.hand.copy());
    copy.lookedAt = this.lookedAt;
    copy.strafeCount = this.strafeCount;
    copy.isTurningLeft = this.isTurningLeft;
    copy.pressed = this.pressed;
    copy.sincePress = this.sincePress;
    copy.bearing = this.bearing;
    return copy;
  }

  /** Call before each tick. */
  drive(pilot: Pilot, dt: number): void {
    // At first, and after the game turned the view, as a gate does.
    if (this.lookedAt === null || Math.abs(pilot.yaw - this.lookedAt) > TURNED_BY_GAME) this.hand.place(pilot.yaw, pilot.pitch);
    const { move } = this;
    if (move === null) {
      pilot.releaseKeys();
      this.look(pilot, dt);
      return;
    }
    if (!this.hasBegun) this.begin(move, pilot);
    this.play(move, pilot, dt);
    this.finishPress(pilot, dt);
    this.look(pilot, dt);
  }

  private play(move: ProMove, pilot: Pilot, dt: number): void {
    switch (move.kind) {
      case 'flight':
        this.fly(move, pilot, dt);
        return;
      case 'climb':
        this.climb(move, pilot);
        return;
      case 'slide':
        this.slide(move, pilot, dt);
        return;
      case 'swim':
        this.swim(move, pilot, dt);
        return;
      case 'wait':
        this.wait(pilot, dt);
    }
  }

  /** A strafe key that just went down stays down for a moment, whatever comes next. */
  private finishPress({ keys }: Pilot, dt: number): void {
    this.sincePress += dt;
    const wanted = keys.left ? 'left' : keys.right ? 'right' : null;
    if (wanted === this.pressed) return;
    if (this.pressed !== null && this.sincePress < SHORTEST_PRESS) {
      keys.left = this.pressed === 'left';
      keys.right = this.pressed === 'right';
      return;
    }
    this.pressed = wanted;
    this.sincePress = 0;
  }

  private look(pilot: Pilot, dt: number): void {
    const { yaw, pitch } = this.hand.move(dt);
    pilot.look(yaw, pitch);
    this.lookedAt = yaw;
  }

  private begin(move: ProMove, pilot: Pilot): void {
    const { player } = pilot;
    this.hasBegun = true;
    this.untilCorrection = 0;
    this.leg = 0;
    this.ran = 0;
    this.waited = 0;
    this.strafe = -1;
    this.strafeLeft = 0;
    this.sinceTakeoff = 0;
    this.runFrom = null;
    this.isAway = !player.onGround && !player.onLadder;
    pilot.releaseKeys();
    if (move.kind === 'climb') {
      this.hand.turnTo(move.yaw, move.turnSeconds);
      this.hand.tiltTo(move.pitch, move.turnSeconds);
    }
    if (move.kind === 'slide') this.hand.tiltTo(SLIDE_HAND.pitch, TILT.seconds);
    if (move.kind === 'flight' && move.runTo !== undefined && !this.isAway) {
      this.runFrom = [pilot.position.x, pilot.position.z];
    }
  }

  /** The player got to the end of the move. */
  isOver({ player, position }: Pilot): boolean {
    const { move } = this;
    if (!this.hasBegun || move === null) return false;
    if (move.kind === 'climb') return !player.onLadder;
    if (move.kind === 'wait') return this.hasWaited(move);
    if (move.kind === 'slide') return (this.slopes[move.slope]?.line.locate(position.x, position.y, position.z).at ?? 1) >= (move.leave ?? 1);
    if (move.kind === 'swim') {
      const isOut = this.isAway && player.onGround && player.waterLevel < WATER_LEVEL.Waist;
      // A swimmer who comes out of the side of the water flies on. One who hops out is held against the ledge.
      const isDry = this.isAway && player.waterLevel === WATER_LEVEL.NotInWater && move.riseFrom === undefined;
      return isOut || isDry || player.onLadder || this.leg >= move.through.length;
    }
    if (!this.isAway) return false;
    if (move.into === 'ladder') return player.onLadder;
    if (move.into === 'water') return player.waterLevel >= WATER_LEVEL.Waist;
    if (move.into === 'slide') return player.surfing && this.sinceTakeoff > SLOPE_CLEARANCE;
    return player.onGround;
  }

  private hasWaited({ seconds }: Wait): boolean {
    return this.waited >= seconds;
  }

  private wait({ keys }: Pilot, dt: number): void {
    keys.jump = false;
    keys.left = false;
    keys.right = false;
    this.waited += dt;
  }

  private fly(move: Flight, pilot: Pilot, dt: number): void {
    const { keys, player } = pilot;
    if (this.runFrom !== null) {
      if (!this.hasRun(move, this.runFrom, pilot, dt)) return;
      this.runFrom = null;
    }
    if (this.sinceTakeoff === 0) {
      this.bearing = yawTo(pilot.position, ...move.land);
      this.hand.tiltTo(move.pitch ?? this.tilt(move, pilot), TILT.seconds);
    }
    keys.forward = false;
    if (!player.onGround && !player.onLadder) this.isAway = true;
    this.sinceTakeoff += dt;
    keys.jump = !this.isAway || this.sinceTakeoff < JUMP_HOLD || move.glide === true;
    keys.duck = move.tuck !== undefined && this.sinceTakeoff > move.tuck;
    this.swing(move, pilot, dt);
    if (move.reach !== undefined && this.sinceTakeoff > move.reach) {
      keys.forward = true;
      keys.left = false;
      keys.right = false;
    }
  }

  /** Runs to the takeoff spot. True once the player is past it. */
  private hasRun(move: Flight, from: Spot, pilot: Pilot, dt: number): boolean {
    const { runTo: to, lean } = move;
    const { position, keys, velocity, player } = pilot;
    if (to === undefined) return true;
    // The last key of the flight here may still be down.
    keys.left = false;
    keys.right = false;
    if (move.prestrafe !== undefined) return this.hasPrestrafed(move.prestrafe, to, move.land, pilot, dt);
    const wayX = to[0] - from[0];
    const wayZ = to[1] - from[1];
    if ((position.x - to[0]) * wayX + (position.z - to[1]) * wayZ >= 0) return true;
    keys.forward = true;
    this.untilCorrection -= dt;
    if (lean !== undefined) {
      const side = lean.side === 'left' ? 1 : -1;
      keys[lean.side] = true;
      this.isTurningLeft = lean.side === 'left';
      if (this.untilCorrection > 0) return false;
      const heading = player.horizontalSpeed > LEAN_FROM_SPEED ? yawOf(velocity.x, velocity.z) : yawTo(position, ...to);
      this.hand.turnTo(heading + side * (lean.angle - DIAGONAL), RUN_CORRECTION.seconds);
      this.untilCorrection = RUN_CORRECTION.every;
      return false;
    }
    if (this.untilCorrection <= 0 && distanceTo(position, ...to) > NEAR) {
      this.hand.turnTo(yawTo(position, ...to), RUN_CORRECTION.seconds);
      this.untilCorrection = RUN_CORRECTION.every;
    }
    return false;
  }

  private hasPrestrafed({ side, from, to, wait, seconds }: Prestrafe, takeoff: Spot, land: Spot, { position, keys }: Pilot, dt: number): boolean {
    const wayX = land[0] - takeoff[0];
    const wayZ = land[1] - takeoff[1];
    if ((position.x - takeoff[0]) * wayX + (position.z - takeoff[1]) * wayZ >= 0) return true;
    keys.forward = true;
    keys[side] = true;
    this.isTurningLeft = side === 'left';
    const ahead = yawOf(wayX, wayZ);
    if (this.ran === 0) this.hand.turnTo(ahead + from, RUN_CORRECTION.seconds);
    const isWaiting = this.ran < wait;
    this.ran += dt;
    if (isWaiting && this.ran >= wait) this.hand.turnTo(ahead + to, seconds);
    return false;
  }

  /** Down toward the landing spot. */
  private tilt({ land }: Flight, { position, player }: Pilot): number {
    const away = Math.max(NEAR, distanceTo(position, ...land));
    const down = Math.atan2(player.eyeHeight, away) * RADIANS_TO_DEGREES;
    return clamp(-down * TILT.part, TILT.min, TILT.max);
  }

  /** Alternating sweeps, one key each. After the last one the last two repeat. */
  private swing({ strafes, land, steer = 0 }: Flight, pilot: Pilot, dt: number): void {
    const { keys, position, velocity } = pilot;
    this.strafeLeft -= dt;
    this.sinceStrafe += dt;
    if (this.strafeLeft <= 0) {
      this.strafe++;
      const { length } = strafes;
      const beyond = this.strafe - length;
      const next = strafes[beyond < 0 ? this.strafe : Math.max(0, length - 2 + (beyond % 2))];
      if (next === undefined) return;
      if (distanceTo(position, ...land) > NEAR) this.bearing = yawTo(position, ...land);
      const wasTurningLeft = this.isTurningLeft;
      const off = steer === 0 ? 0 : clamp(turnBetween(yawOf(velocity.x, velocity.z), this.bearing), -MOST_OFF, MOST_OFF);
      this.isTurningLeft = this.hand.turnTo(this.bearing + next.past + steer * off, next.seconds) > 0;
      this.strafeLeft += next.seconds;
      this.sinceStrafe = wasTurningLeft === this.isTurningLeft ? Infinity : 0;
      this.strafeCount++;
    }
    const gap = KEY_GAPS[this.strafeCount % KEY_GAPS.length] ?? 0;
    const isHeld = this.sinceStrafe > gap;
    keys.left = isHeld && this.isTurningLeft;
    keys.right = isHeld && !this.isTurningLeft;
  }

  private climb({ side, jumpAt }: Climb, { keys, position }: Pilot): void {
    const isLeaving = jumpAt !== undefined && position.y >= jumpAt;
    keys.jump = isLeaving;
    keys.forward = !isLeaving;
    // Both are set: the last key of the flight here may still be down.
    keys.left = !isLeaving && side === 'left';
    keys.right = !isLeaving && side === 'right';
  }

  private swim({ through, turnSeconds, riseFrom = Infinity }: Swim, { keys, position, player }: Pilot, dt: number): void {
    if (player.waterLevel >= WATER_LEVEL.Waist) this.isAway = true;
    const to = through[this.leg];
    if (to === undefined) return;
    const away = Math.hypot(to[0] - position.x, to[1] - position.y, to[2] - position.z);
    if (away < SWIM.near) {
      this.leg++;
      this.untilCorrection = 0;
      return;
    }
    keys.forward = true;
    keys.left = false;
    keys.right = false;
    keys.jump = this.leg >= riseFrom;
    this.untilCorrection -= dt;
    if (this.untilCorrection > 0) return;
    this.untilCorrection = SWIM.every;
    this.hand.turnTo(yawTo(position, to[0], to[2]), turnSeconds);
    this.hand.tiltTo(Math.asin((to[1] - position.y) / away) * RADIANS_TO_DEGREES, turnSeconds);
  }

  /**
   * Holds into the slope. Each tick the keys give what is missing to 30 along
   * the way they push, so the angle of the view decides how hard that is, and
   * with it whether the player climbs or sinks. A bend takes part of the push,
   * or gives some.
   */
  private slide(move: Slide, { keys, position, velocity }: Pilot, dt: number): void {
    const slope = this.slopes[move.slope];
    if (slope === undefined) return;
    const { line, face, steepness } = slope;
    const isLeft = face === 'right';
    keys.left = isLeft;
    keys.right = !isLeft;
    this.untilCorrection -= dt;
    if (this.untilCorrection > 0) return;
    this.untilCorrection = SLIDE_HAND.every;
    const { gain, maxClimb, maxAngle, every, seconds } = SLIDE_HAND;
    const { at, width } = line.locate(position.x + velocity.x * every, position.y, position.z + velocity.z * every);
    const climb = clamp((width - widthAt(move.line, at)) * gain, -maxClimb, maxClimb);
    const speed = Math.max(1, Math.hypot(velocity.x, velocity.z));
    const push = (GRAVITY * steepness + line.bend * speed ** 2) * dt;
    const sine = clamp((AIR_PUSH - push - climb) / speed, -1, 1);
    const angle = clamp(Math.asin(sine) * RADIANS_TO_DEGREES, -maxAngle, maxAngle);
    // On a bend the view has to be where the player is by the time the sweep ends.
    const ahead = line.yawAt(at + (speed * seconds) / line.length);
    this.hand.turnTo(ahead + (isLeft ? -angle : angle), seconds);
  }
}
