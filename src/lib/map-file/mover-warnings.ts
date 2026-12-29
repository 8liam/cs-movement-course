import { HULL_HALF_WIDTH, HULL_STAND_HEIGHT, NON_JUMP_VELOCITY, STANDABLE_NORMAL, createTraceResult, vec3 } from '@unsurf/cs-movement';
import type { Brush } from '@unsurf/cs-movement';
import type { Box, Point } from '../geometry/geometry.types';
import { length } from '../geometry/vector';
import type { BuiltRoom } from '../map/map.types';
import { traceBrush } from '../movers/mover-world';
import type { BuiltBooster, BuiltPlatform } from '../room/room.types';
import { SPAWN_LIFT } from '../sandbox/sandbox.config';
import { WARNING_LIMITS } from './map-file.config';
import { WARNING_TEXT } from './problems.config';

const MINS = vec3(-HULL_HALF_WIDTH, 0, -HULL_HALF_WIDTH);
const MAXS = vec3(HULL_HALF_WIDTH, HULL_STAND_HEIGHT, HULL_HALF_WIDTH);
const HOME: Point = [0, 0, 0];

/** A solid as the points that it reaches farthest with. */
type Shape = Pick<BuiltPlatform, 'brush' | 'faces'>;

/** Is all of one shape in front of a side of the other? */
function isApart({ planes }: Brush, { faces }: Pick<Shape, 'faces'>, [x, y, z]: Point): boolean {
  const { gap } = WARNING_LIMITS;
  return planes.some(({ normal, dist }) =>
    faces.every(({ points }) => points.every((point) => (point[0] + x) * normal.x + (point[1] + y) * normal.y + (point[2] + z) * normal.z > dist - gap)),
  );
}

/** Is a platform inside something solid, this far along its way? Touching it is fine. */
function isInWall({ solids, ladders }: BuiltRoom, platform: BuiltPlatform, [x, y, z]: Point): boolean {
  const { min, max } = platform.brush;
  return [...solids, ...ladders].some((other) => {
    const { min: low, max: high } = other.brush;
    if (min.x + x >= high.x || max.x + x <= low.x || min.y + y >= high.y || max.y + y <= low.y || min.z + z >= high.z || max.z + z <= low.z) return false;
    return !isApart(other.brush, platform, [x, y, z]) && !isApart(platform.brush, other, [-x, -y, -z]);
  });
}

/** What is odd about a platform. */
export function platformTroubles(room: BuiltRoom, platform: BuiltPlatform): string[] {
  const { travel, seconds, brush } = platform;
  const speed = length(travel) / seconds;
  return [
    ...(length(travel) < WARNING_LIMITS.travel ? [WARNING_TEXT.platformStill] : []),
    ...(speed > WARNING_LIMITS.platformSpeed ? [WARNING_TEXT.platformFast(Math.round(speed))] : []),
    ...(isInWall(room, platform, HOME) ? [WARNING_TEXT.platformBegins] : []),
    ...(length(travel) >= WARNING_LIMITS.travel && isInWall(room, platform, travel) ? [WARNING_TEXT.platformEnds] : []),
    ...(brush.max.y + Math.min(0, travel[1]) < room.definition.killY ? [WARNING_TEXT.platformTooLow] : []),
  ];
}

/** Does a platform run into someone at this spawn? One that comes from below only lifts them. */
export function isInWayOf({ platforms }: BuiltRoom, [x, y, z]: Point): boolean {
  const start = vec3(x, y + SPAWN_LIFT, z);
  return platforms.some(({ brush, travel }) => {
    const { fraction, startSolid, normal } = traceBrush(start, vec3(x - travel[0], start.y - travel[1], z - travel[2]), MINS, MAXS, brush, createTraceResult());
    return startSolid || (fraction < 1 && normal !== null && normal.y < STANDABLE_NORMAL);
  });
}

function boxOf({ brush: { min, max } }: BuiltBooster): Box {
  return { min: [min.x, min.y, min.z], max: [max.x, max.y, max.z] };
}

/** What is odd about a booster. `isBlocked` says that no player fits into a box. */
export function boosterTrouble({ definition, world }: BuiltRoom, booster: BuiltBooster, isBlocked: (box: Box) => boolean): string | null {
  const { push, speed } = booster;
  const box = boxOf(booster);
  if (isBlocked(box)) return WARNING_TEXT.boosterBlocked;
  if (push[1] * speed > NON_JUMP_VELOCITY) return null;
  const { min, max } = box;
  const [x, z] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
  const feet = vec3(x, max[1], z);
  const isOnGround = world.trace(feet, vec3(x, min[1] - WARNING_LIMITS.gap, z), MINS, vec3(HULL_HALF_WIDTH, 1, HULL_HALF_WIDTH)).fraction < 1;
  if (!isOnGround) return null;
  if (push[1] >= STANDABLE_NORMAL) return WARNING_TEXT.boosterWeak(NON_JUMP_VELOCITY);
  const { prestrafe } = definition.settings;
  return prestrafe === 'free' ? null : WARNING_TEXT.boosterHeld;
}
