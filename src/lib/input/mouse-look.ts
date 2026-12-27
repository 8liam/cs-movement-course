import { PITCH_CLAMP } from '@unsurf/cs-movement';
import type { PlayerController } from '@unsurf/cs-movement';
import { MOUSE_SPIKE_COUNTS, MOUSE_SPIKE_RATIO, MOUSE_SPIKE_SLACK } from './input.config';

function isSpike(now: number, before: number): boolean {
  const size = Math.abs(now);
  return size > MOUSE_SPIKE_COUNTS && size > MOUSE_SPIKE_RATIO * Math.abs(before) + MOUSE_SPIKE_SLACK;
}

/** Raw mouse counts to view angles, the way Source does it: counts x sensitivity x m_yaw. */
export class MouseLook {
  private lastX = 0;
  private lastY = 0;
  private skipNext = true;

  /** The first movement after locking the pointer can hold the whole way it travelled before. */
  restart(): void {
    this.skipNext = true;
    this.lastX = 0;
    this.lastY = 0;
  }

  move(player: PlayerController, dx: number, dy: number): void {
    const skip = this.skipNext || isSpike(dx, this.lastX) || isSpike(dy, this.lastY);
    this.skipNext = false;
    this.lastX = dx;
    this.lastY = dy;
    if (skip) return;
    const degrees = player.settings.sensitivity * player.settings.mYaw;
    player.yaw -= dx * degrees;
    player.pitch = Math.max(-PITCH_CLAMP, Math.min(PITCH_CLAMP, player.pitch - dy * degrees));
  }
}
