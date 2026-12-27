import { DEFAULT_SETTINGS, cos, length2D, sin } from '@unsurf/cs-movement';
import type { PlayerController } from '@unsurf/cs-movement';
import { KZT, KZT_HOP_SPEED } from './kzt-prestrafe.config';

export interface KztState {
  /** Times the running speed. */
  boost: number;
  /** Seconds of turning since the player last ran straight or let go of the strafe key. */
  turned: number;
  /** Seconds since the last turn. */
  still: number;
  yaw: number;
}

const RADIANS = Math.PI / 180;

/** Is the player going the way they look? Backwards, left and right swap. */
function isForward({ velocity, yaw }: PlayerController): boolean {
  return -sin(yaw * RADIANS) * velocity.x - cos(yaw * RADIANS) * velocity.z > 0;
}

function limitSpeed({ velocity }: PlayerController, limit: number): void {
  const speed = length2D(velocity);
  if (speed <= limit) return;
  velocity.x *= limit / speed;
  velocity.z *= limit / speed;
}

/** The KZTimer prestrafe: running in a turn with a strafe key raises the speed limit on the ground. */
export class KztPrestrafe {
  /** All there is to remember, for anyone who saves a moment. */
  readonly state: KztState = { boost: 1, turned: 0, still: 0, yaw: 0 };

  reset({ yaw }: PlayerController): void {
    Object.assign(this.state, { boost: 1, turned: 0, still: 0, yaw });
  }

  /** Call before the physics tick, with the view and the keys of that tick. */
  beforeTick(player: PlayerController, dt: number): void {
    const { runSpeed, crouchSpeed } = DEFAULT_SETTINGS;
    const limit = player.onGround ? this.turn(player, dt) : 1;
    this.state.yaw = player.yaw;
    player.settings.runSpeed = runSpeed * limit;
    player.settings.crouchSpeed = crouchSpeed * limit;
    if (player.onGround && player.input.jump) limitSpeed(player, KZT_HOP_SPEED);
  }

  /** Gives the limit for this tick, as a part of the running speed. */
  private turn(player: PlayerController, dt: number): number {
    const { state } = this;
    const { left, right } = player.input;
    const turn = player.yaw - state.yaw;
    if (turn === 0) {
      state.still += dt;
      if (state.still > KZT.keeps) state.boost = 1;
      return state.boost;
    }
    if (left === right || player.horizontalSpeed < KZT.fromSpeed) {
      // The boost comes back when the key does, soon enough.
      state.turned = 0;
      return 1;
    }
    state.still = 0;
    const isAlong = (left === turn > 0) === isForward(player);
    if (!isAlong) {
      state.boost = Math.max(1, state.boost - KZT.against * dt);
      return state.boost;
    }
    state.turned += dt;
    const change = state.turned < KZT.lasts ? KZT.gain : -KZT.fade;
    state.boost = Math.min(KZT.most, Math.max(1, state.boost + change * dt));
    return state.boost;
  }
}
