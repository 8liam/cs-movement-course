import type { BuiltRoom } from '../lib/map/map.types';
import { CROWD_CELL } from './board.config';

function cellOf(coordinate: number): number {
  return Math.floor(coordinate / CROWD_CELL.size);
}

/**
 * The most solids that the physics may have to look at in one place. It looks at everything in the cells around a
 * player, at any height, and the work grows with the square of that. A few thousand in one place can make a tick
 * take longer than all the ticks of another map.
 */
export function crowdOf({ solids }: Pick<BuiltRoom, 'solids'>): number {
  const cells = new Map<string, number>();
  let everywhere = 0;
  for (const { brush: { min, max } } of solids) {
    const [x0, x1, z0, z1] = [cellOf(min.x), cellOf(max.x), cellOf(min.z), cellOf(max.z)];
    // The physics looks at such a large one wherever the player is.
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > CROWD_CELL.most) {
      everywhere++;
      continue;
    }
    // A player on the corner of four cells is in all of them, so each solid counts for the corners around it.
    for (let x = x0; x <= x1 + 1; x++) {
      for (let z = z0; z <= z1 + 1; z++) {
        const key = `${x} ${z}`;
        cells.set(key, (cells.get(key) ?? 0) + 1);
      }
    }
  }
  let most = 0;
  for (const count of cells.values()) most = Math.max(most, count);
  return most + everywhere;
}
