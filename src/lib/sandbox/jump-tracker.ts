import type { PlayerController } from '@unsurf/cs-movement';
import { JUMP_DISTANCE_HULL, LEVEL_JUMP_TOLERANCE } from './sandbox.config';
import type { JumpState } from './sandbox.types';

/** Watches the player tick by tick and measures every jump. */
export class JumpTracker {
  readonly state: JumpState = {
    takeoffs: 0,
    takeoffSpeed: 0,
    landings: 0,
    distance: 0,
    level: false,
  };
  private fromX = 0;
  private fromY = 0;
  private fromZ = 0;
  private wasOnGround = false;
  private jumping = false;

  /** Call before the physics tick, while the feet are still where the jump starts. */
  beforeTick(player: PlayerController): void {
    this.wasOnGround = player.onGround;
    if (!player.onGround) return;
    this.fromX = player.origin.x;
    this.fromY = player.origin.y;
    this.fromZ = player.origin.z;
  }

  /** Returns true on the tick a jump lands. */
  afterTick(player: PlayerController): boolean {
    if (this.wasOnGround && !player.onGround && player.velocity.y > 0 && !player.onLadder) {
      this.jumping = true;
      this.state.takeoffs++;
      this.state.takeoffSpeed = player.horizontalSpeed;
      return false;
    }
    if (!this.jumping) return false;
    if (player.surfing || player.onLadder || player.waterLevel > 0) {
      this.jumping = false;
      return false;
    }
    if (!player.onGround) return false;
    this.jumping = false;
    const { origin } = player;
    this.state.landings++;
    const dx = origin.x - this.fromX;
    const dz = origin.z - this.fromZ;
    this.state.distance = Math.sqrt(dx * dx + dz * dz) + JUMP_DISTANCE_HULL;
    this.state.level = Math.abs(origin.y - this.fromY) < LEVEL_JUMP_TOLERANCE;
    return true;
  }

  /** Forgets a jump in progress, so a teleport never counts as one. */
  cancel(): void {
    this.jumping = false;
    this.wasOnGround = false;
  }
}
