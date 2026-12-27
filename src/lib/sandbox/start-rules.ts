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
 * fine. A hop right after a landing keeps none of its extra speed, and rooms
 * with a prespeed never let a player go faster than that. The tick that leaves
 * the start is held to both. What a player gains in the air after it is theirs.
 */
export class StartRules {
  private wasAtStart = false;
  private wasOnGround = false;
  /** On the ground since the last landing, in ticks. */
  private stood = 0;

  /** Call before the physics tick. */
  beforeTick({ onGround, groundTicksSinceLanding }: PlayerController, isAtStart: boolean): void {
    this.wasAtStart = isAtStart;
    this.wasOnGround = onGround;
    this.stood = groundTicksSinceLanding;
  }

  /** Call right after it. */
  afterTick(player: PlayerController, dt: number, isAtStart: boolean, prespeed = Infinity): void {
    if (!isAtStart && !this.wasAtStart) return;
    const { onGround, onLadder, velocity } = player;
    const hasJumped = this.wasOnGround && !onGround && !onLadder && velocity.y > 0;
    if (hasJumped && this.stood * dt < HOP_WINDOW) limitSpeed(player, HOP_SPEED);
    limitSpeed(player, prespeed);
  }
}
