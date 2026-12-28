import { length2D } from '@unsurf/cs-movement';
import type { PlayerController } from '@unsurf/cs-movement';
import { HOP_SPEED, HOP_WINDOW } from './sandbox.config';

function limitSpeed({ velocity }: PlayerController, limit: number): void {
  const speed = length2D(velocity);
  if (speed <= limit) return;
  velocity.x *= limit / speed;
  velocity.z *= limit / speed;
}

/**
 * What timers do about speed from before the clock. A run-up and one jump are
 * fine. A hop right after a landing keeps none of its extra speed. Rooms with
 * a prespeed never let a player go faster than that, and in the others whoever
 * flies into the start has to stand on its ground for as long first. The tick
 * that leaves the start is held to all of it. What a player gains in the air after
 * it is theirs.
 */
export class StartRules {
  private wasAtStart = false;
  private wasOnGround = false;
  /** Has the player stood in the start since they came into it, or been put there? */
  private hasSettled = false;
  /** On the ground since the last landing, in ticks. */
  private stood = 0;

  /** Call when the player is put somewhere, which is always at a standstill. */
  place(): void {
    this.hasSettled = true;
  }

  /** Call before the physics tick. */
  beforeTick({ onGround, groundTicksSinceLanding }: PlayerController, isAtStart: boolean): void {
    this.wasAtStart = isAtStart;
    this.wasOnGround = onGround;
    this.stood = groundTicksSinceLanding;
  }

  /** Call right after it. */
  afterTick(player: PlayerController, dt: number, isAtStart: boolean, prespeed = Infinity): void {
    if (!isAtStart && !this.wasAtStart) return;
    if (!this.wasAtStart) this.hasSettled = false;
    const { onGround, onLadder, velocity, groundTicksSinceLanding } = player;
    if (onGround && groundTicksSinceLanding * dt >= HOP_WINDOW) this.hasSettled = true;
    const hasJumped = this.wasOnGround && !onGround && !onLadder && velocity.y > 0;
    const isFlyingIn = !this.hasSettled && prespeed === Infinity;
    if (isFlyingIn || (hasJumped && this.stood * dt < HOP_WINDOW)) limitSpeed(player, HOP_SPEED);
    limitSpeed(player, prespeed);
  }
}
