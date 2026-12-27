import { STANDABLE_NORMAL, vec3 } from '@unsurf/cs-movement';
import type { Brush, Vec3, World } from '@unsurf/cs-movement';
import type { BuiltRoom } from '../map/map.types';
import {
  CLIMB_FROM_GROUND,
  CLIMB_FROM_WATER,
  LADDER_REACH,
  LAYER_STEP,
  TRAP_GRID,
} from './testing.config';

const MINS = vec3(-16, 0, -16);
const DUCKED_MAXS = vec3(16, 54, 16);

interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Highest feet position the player can get up to from here without moving sideways. */
  readonly climb: number;
}

interface Column {
  /** Top down. */
  readonly spots: readonly Spot[];
  /** Whoever drops past the lowest spot falls out of the room. */
  readonly hasPit: boolean;
}

function near(brush: Brush, x: number, z: number, reach: number): boolean {
  return (
    x > brush.min.x - reach &&
    x < brush.max.x + reach &&
    z > brush.min.z - reach &&
    z < brush.max.z + reach
  );
}

function climbFrom(world: World, feet: Readonly<Vec3>): number {
  let climb = feet.y + CLIMB_FROM_GROUND;
  for (const { min, max } of world.water) {
    const wet = near({ planes: [], min, max }, feet.x, feet.z, 0) && feet.y < max.y && feet.y >= min.y - 1;
    if (wet) climb = Math.max(climb, max.y + CLIMB_FROM_WATER);
  }
  for (const ladder of world.ladders) {
    if (near(ladder, feet.x, feet.z, LADDER_REACH) && climb > ladder.min.y) {
      climb = Math.max(climb, ladder.max.y + CLIMB_FROM_GROUND);
    }
  }
  return climb;
}

function key(x: number, z: number): string {
  return `${x},${z}`;
}

/** Every height the ducked hull can stand at in one column, top down. */
function dropColumn({ definition: { killY }, bounds, world }: BuiltRoom, x: number, z: number): Column {
  const spots: Spot[] = [];
  let y = bounds.max[1];
  while (y > killY) {
    const start = vec3(x, y, z);
    if (!world.isPositionFree(start, MINS, DUCKED_MAXS)) {
      y -= LAYER_STEP;
      continue;
    }
    const hit = world.trace(start, vec3(x, killY, z), MINS, DUCKED_MAXS);
    if (hit.fraction === 1) return { spots, hasPit: true };
    if (hit.normal !== null && hit.normal.y >= STANDABLE_NORMAL) {
      spots.push({ x, y: hit.endPos.y, z, climb: climbFrom(world, hit.endPos) });
    }
    y = hit.endPos.y - LAYER_STEP;
  }
  return { spots, hasPit: false };
}

/**
 * Drops the player onto every part of the room and floods back from the start:
 * a spot is a trap when no chain of walking, jumping, dropping, swimming or
 * climbing leads from it to the start or into a pit that resets.
 */
export function findTraps(room: BuiltRoom): string[] {
  const columns = new Map<string, Column>();
  const { min, max } = room.bounds;
  for (let x = min[0] + TRAP_GRID; x < max[0]; x += TRAP_GRID) {
    for (let z = max[2] - TRAP_GRID; z > min[2]; z -= TRAP_GRID) {
      columns.set(key(x, z), dropColumn(room, x, z));
    }
  }
  const spots = [...columns.values()].flatMap((column) => column.spots);
  // A gate takes away whoever stands in it.
  const gates = room.stages.filter(({ isWarp }) => isWarp).map(({ zone }) => zone);
  const resets = [...room.zones.start, ...room.zones.reset, ...gates];
  const safe = new Set<Spot>(
    spots.filter(({ x, y, z }) =>
      resets.some(
        (zone) =>
          x > zone.min[0] - 16 && x < zone.max[0] + 16 &&
          z > zone.min[2] - 16 && z < zone.max[2] + 16 &&
          y + 54 > zone.min[1] && y < zone.max[1],
      ),
    ),
  );
  const neighbours = ({ x, z }: Spot): (Column | undefined)[] =>
    [-1, 0, 1].flatMap((dx) =>
      [-1, 0, 1].map((dz) => columns.get(key(x + dx * TRAP_GRID, z + dz * TRAP_GRID))),
    );
  for (let grew = true; grew; ) {
    grew = false;
    for (const spot of spots) {
      if (safe.has(spot)) continue;
      const escapes = neighbours(spot).some(
        (column) =>
          column !== undefined &&
          ((column.hasPit && column.spots.every(({ y }) => y > spot.climb)) ||
            column.spots.some((next) => next !== spot && safe.has(next) && next.y <= spot.climb)),
      );
      if (!escapes) continue;
      safe.add(spot);
      grew = true;
    }
  }
  return spots
    .filter((spot) => !safe.has(spot) && spot.y < max[1] - 1)
    .map(({ x, y, z }) => `${x} ${y.toFixed(0)} ${z}`);
}
