import type { Brush, Vec3 } from '@unsurf/cs-movement';
import { World } from '@unsurf/cs-movement';
import type { Point } from '../geometry/geometry.types';
import type { BuiltRoom } from '../map/map.types';
import { SHELL } from './overlook.config';

type Axis = 'x' | 'y' | 'z';
const AXES = ['x', 'y', 'z'] as const satisfies readonly Axis[];

type Extent = Pick<Brush, 'min' | 'max'>;

function around(brushes: readonly Brush[]): Extent {
  const edge = (pick: (...values: number[]) => number, of: (brush: Brush) => Vec3): Vec3 => {
    const at = (axis: Axis): number => brushes.map((brush) => of(brush)[axis]).reduce((a, b) => pick(a, b));
    return { x: at('x'), y: at('y'), z: at('z') };
  };
  return { min: edge(Math.min, ({ min }) => min), max: edge(Math.max, ({ max }) => max) };
}

/** Is it one side of the box that the map stands in? The floor is not: things stand on it. */
function isShell({ min, max }: Brush, box: Extent): boolean {
  return AXES.some((axis) => {
    const size = box.max[axis] - box.min[axis];
    const isAtTop = max[axis] >= box.max[axis] - SHELL.edge;
    const isAtEdge = isAtTop || (axis !== 'y' && min[axis] <= box.min[axis] + SHELL.edge);
    if (!isAtEdge || max[axis] - min[axis] > size * SHELL.thin) return false;
    return AXES.every((other) => other === axis || max[other] - min[other] >= (box.max[other] - box.min[other]) * SHELL.cover);
  });
}

function isOn({ min, max }: Brush, [x, y, z]: Point): boolean {
  const near = SHELL.sign;
  return x > min.x - near && x < max.x + near && y > min.y - near && y < max.y + near && z > min.z - near && z < max.z + near;
}

/**
 * The same map without the walls and the ceiling around it, for looking at it from outside. Many maps stand in a
 * box, and nobody would see more than that. Not for playing.
 */
export function openRoom(room: BuiltRoom): BuiltRoom {
  if (room.solids.length === 0) return room;
  const box = around(room.solids.map(({ brush }) => brush));
  const shell = room.solids.filter(({ brush }) => isShell(brush, box));
  const solids = room.solids.filter((solid) => !shell.includes(solid));
  if (solids.length === 0 || solids.length === room.solids.length) return room;
  const world = new World();
  world.solids.push(...solids.map(({ brush }) => brush));
  world.ladders.push(...room.world.ladders);
  world.water.push(...room.world.water);
  // Text on such a wall would hang in the air.
  const labels = room.labels.filter(({ on, at }) => on === 'floor' || !shell.some(({ brush }) => isOn(brush, at)));
  return { ...room, solids, world, labels };
}
