import type { Vec3, World } from '@unsurf/cs-movement';
import { clamp } from '../../utils/clamp';
import type { GhostSpot } from '../replay/ghost';
import { add, scale } from '../geometry/vector';
import { aimOf } from '../overlook/overlook';
import type { View } from '../render/stage.types';
import { FOLLOW } from './viewer.config';

const HULL_MIN: Vec3 = { x: -FOLLOW.hull, y: -FOLLOW.hull, z: -FOLLOW.hull };
const HULL_MAX: Vec3 = { x: FOLLOW.hull, y: FOLLOW.hull, z: FOLLOW.hull };

/** The shorter way around, in degrees from -180 to 180. */
export function turnBetween(from: number, to: number): number {
  const turn = (((to - from) % 360) + 540) % 360;
  return turn - 180;
}

/** A camera behind a player that turns after them, softer than their mouse, and stays out of walls. */
export class FollowCamera {
  private yaw = 0;
  private isFresh = true;

  /** After a jump in the run it stands behind the player at once. */
  reset(): void {
    this.isFresh = true;
  }

  /** `view` has the eyes of the player, and gets the camera. `elapsed` is in seconds. */
  place(view: View, spot: Readonly<GhostSpot>, world: World, elapsed: number): void {
    const share = this.isFresh ? 1 : 1 - Math.exp(-FOLLOW.turnRate * elapsed);
    this.isFresh = false;
    this.yaw += turnBetween(this.yaw, view.yaw) * share;
    const [lowest, highest] = FOLLOW.pitchRange;
    const pitch = clamp(FOLLOW.pitch + view.pitch * FOLLOW.pitchShare, lowest, highest);
    const from: Vec3 = { x: spot.x, y: spot.y + Math.min(FOLLOW.height, spot.height), z: spot.z };
    const back = scale(aimOf(this.yaw, pitch).ahead, -FOLLOW.distance);
    const [x, y, z] = add([from.x, from.y, from.z], back);
    const { fraction, startSolid } = world.trace(from, { x, y, z }, HULL_MIN, HULL_MAX);
    // With no room for the camera around the head it goes to the eyes, which are never in a wall.
    const reach = startSolid ? 0 : Math.max(0, fraction - FOLLOW.gap / FOLLOW.distance);
    if (reach > 0) {
      view.x = from.x + back[0] * reach;
      view.y = from.y + back[1] * reach;
      view.z = from.z + back[2] * reach;
    }
    view.yaw = this.yaw;
    view.pitch = pitch + FOLLOW.tilt;
    view.submerged = world.isPointInWater(view);
  }
}
