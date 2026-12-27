import type { ThingKey } from '../editor/editor.types';
import { hitsAlong, pointOn } from '../editor/pick';
import type { Point } from '../geometry/geometry.types';
import { length, scale, subtract } from '../geometry/vector';
import type { MapFile } from '../map-file/map-file.types';
import { SIGHT_ROOM } from './camera.config';

/**
 * Where a camera can stand on the way from `target` to `wanted` with nothing solid in between, so that a map
 * with walls around it is not looked at from behind a wall. It is `wanted` itself when nothing is in the way.
 */
export function inSight(map: MapFile, target: Point, wanted: Point, isOff: (key: ThingKey) => boolean): Point {
  const way = subtract(wanted, target);
  const far = length(way);
  if (far === 0) return wanted;
  const ray = { from: target, along: scale(way, 1 / far) };
  const wall = hitsAlong(map, ray, isOff).find(({ thing }) => thing.kind === 'part');
  if (wall === undefined || wall.distance >= far) return wanted;
  return pointOn(ray, Math.max(0, wall.distance - SIGHT_ROOM));
}
