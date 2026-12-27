import { HULL_HALF_WIDTH, HULL_STAND_HEIGHT, STANDABLE_NORMAL, vec3 } from '@unsurf/cs-movement';
import type { Point } from '../geometry/geometry.types';
import type { BuiltRoom } from '../map/map.types';
import { SPAWN_LIFT } from '../sandbox/sandbox.config';
import { EYE_HEIGHT } from './playtest.config';

const MINS = vec3(-HULL_HALF_WIDTH, 0, -HULL_HALF_WIDTH);
const MAXS = vec3(HULL_HALF_WIDTH, HULL_STAND_HEIGHT, HULL_HALF_WIDTH);

/**
 * Where the feet go for someone who wants to play from a camera: on the floor below it, or in the air when
 * there is no floor to stand on. Null where a player does not fit, or has fallen already.
 */
export function feetBelow({ world, bounds, definition: { killY } }: Pick<BuiltRoom, 'world' | 'bounds'> & { readonly definition: { readonly killY: number } }, [x, y, z]: Point): Point | null {
  const feet = vec3(x, y - EYE_HEIGHT, z);
  if (feet.y <= killY || !world.isPositionFree(feet, MINS, MAXS)) return null;
  const { fraction, normal, endPos } = world.trace(feet, vec3(x, Math.min(bounds.min[1], feet.y), z), MINS, MAXS);
  if (fraction === 1 || normal === null || normal.y < STANDABLE_NORMAL) return [x, feet.y, z];
  // A spawn is lifted off the floor by itself.
  return [x, Math.max(endPos.y - SPAWN_LIFT, killY), z];
}
