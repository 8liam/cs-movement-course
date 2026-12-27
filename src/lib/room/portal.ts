import { cos } from '@unsurf/cs-movement';
import { HALF_TURN } from '../geometry/geometry.config';
import { boundsOf } from '../geometry/convex';
import type { Box } from '../geometry/geometry.types';
import { PORTAL } from './portal.config';
import { from } from './ramp';
import { DOOR_HEIGHT, DOOR_WIDTH } from './room.config';
import type { Portal, Spawn } from './room.types';

/** Where a player touches it. */
export function portalZone(portal: Portal): Box {
  const half = DOOR_WIDTH / 2;
  return boundsOf([from(portal, -PORTAL.reach, -half, 0), from(portal, 0, half, DOOR_HEIGHT)]);
}

/** Where someone who comes back through it stands, with it behind them. */
export function portalExit(portal: Portal): Spawn {
  return { at: from(portal, -PORTAL.stepOut, 0, 0), yaw: portal.yaw + HALF_TURN };
}

export function isFacing(portal: Portal, yaw: number): boolean {
  return cos(((yaw - portal.yaw) * Math.PI) / HALF_TURN) > PORTAL.facing;
}
