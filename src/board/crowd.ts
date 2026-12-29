import type { BuiltRoom } from '../lib/map/map.types';
import { CROWD_CELL, PLATFORM_CROWD } from './board.config';

type Span = readonly [from: number, to: number];

function cellOf(coordinate: number): number {
  return Math.floor(coordinate / CROWD_CELL.size);
}

/** All of a way, with the platform at both ends of it. */
function along(from: number, to: number, travel: number): Span {
  return [from + Math.min(0, travel), to + Math.max(0, travel)];
}

/**
 * The most solids that the physics may have to look at in one place. It looks at everything in the cells around a
 * player, at any height, and the work grows with the square of that. A few thousand in one place can make a tick
 * take longer than all the ticks of another map.
 *
 * A platform is somewhere on its way, and one that moves a player looks at all the others a few times more.
 */
export function crowdOf({ solids, platforms }: Pick<BuiltRoom, 'solids' | 'platforms'>): number {
  const cells = new Map<string, number>();
  let everywhere = 0;
  const count = (x: Span, z: Span, weight: number): void => {
    const [x0, x1, z0, z1] = [cellOf(x[0]), cellOf(x[1]), cellOf(z[0]), cellOf(z[1])];
    // The physics looks at such a large one wherever the player is.
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > CROWD_CELL.most) {
      everywhere += weight;
      return;
    }
    // A player on the corner of four cells is in all of them, so each solid counts for the corners around it.
    for (let column = x0; column <= x1 + 1; column++) {
      for (let row = z0; row <= z1 + 1; row++) {
        const key = `${column} ${row}`;
        cells.set(key, (cells.get(key) ?? 0) + weight);
      }
    }
  };
  for (const { brush: { min, max } } of solids) count([min.x, max.x], [min.z, max.z], 1);
  for (const { brush: { min, max }, travel: [x, , z] } of platforms) count(along(min.x, max.x, x), along(min.z, max.z, z), PLATFORM_CROWD);
  let most = 0;
  for (const inCell of cells.values()) most = Math.max(most, inCell);
  return most + everywhere;
}
