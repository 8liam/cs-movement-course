import { STANDABLE_NORMAL, bodyOf, vec3 } from '@unsurf/cs-movement';
import type { Point } from '../geometry/geometry.types';
import type { BuiltRoom } from '../map/map.types';
import { SPAWN_LIFT } from '../sandbox/sandbox.config';
import { EYE_HEIGHT } from './playtest.config';

/**
 * Where the feet go for someone who wants to play from a camera: on the floor below it, or in the air when
 * there is no floor to stand on. Null where a player does not fit, or has fallen already.
 */
export function feetBelow({ world, bounds, definition: { killY, settings } }: Pick<BuiltRoom, 'world' | 'bounds'> & { readonly definition: Pick<BuiltRoom['definition'], 'killY' | 'settings'> }, [x, y, z]: Point): Point | null {
  const feet = vec3(x, y - EYE_HEIGHT, z);
  const { mins, standMaxs } = bodyOf(settings);
  if (feet.y <= killY || !world.isPositionFree(feet, mins, standMaxs)) return null;
  const { fraction, normal, endPos } = world.trace(feet, vec3(x, Math.min(bounds.min[1], feet.y), z), mins, standMaxs);
  if (fraction === 1 || normal === null || normal.y < STANDABLE_NORMAL) return [x, feet.y, z];
  // A spawn is lifted off the floor by itself.
  return [x, Math.max(endPos.y - SPAWN_LIFT, killY), z];
}
