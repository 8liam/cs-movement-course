import type { PlayerController } from '@unsurf/cs-movement';
import { AIR_SPEED_CAP } from '@unsurf/cs-movement';
import type { StrafeSide } from '../trainer/strafe-trainer.types';

const FULL_CIRCLE = 360;

/** Where the player flies, as a view in degrees that is close to the one they have. */
function headingOf({ velocity, yaw }: PlayerController): number {
  const heading = (Math.atan2(-velocity.x, -velocity.z) / Math.PI) * (FULL_CIRCLE / 2);
  return heading + Math.round((yaw - heading) / FULL_CIRCLE) * FULL_CIRCLE;
}

/** Holds the key of one side and the best view for it. `off` is degrees further to that side. */
export function strafeTo(side: StrafeSide, player: PlayerController, off = 0): void {
  const { settings, maxSpeed, surfaceFriction, horizontalSpeed, input } = player;
  Object.assign(input, { left: side === 'left', right: side === 'right' });
  const along = Math.max(0, AIR_SPEED_CAP - (settings.airAccelerate * maxSpeed * surfaceFriction) / settings.tickRate);
  const lag = (Math.asin(Math.min(1, along / Math.max(1, horizontalSpeed))) / Math.PI) * (FULL_CIRCLE / 2);
  player.yaw = headingOf(player) + (side === 'left' ? off - lag : lag - off);
}
