import type { Box } from '../geometry/geometry.types';
import { DOOR_HEIGHT, DOOR_WIDTH, WALL_THICKNESS } from './room.config';
import type { RoomBuilder, Surface } from './room.types';

export interface ShellOptions {
  /** Where the walls start: below the mist for a room with a pit, FLOOR_THICKNESS under zero otherwise. */
  readonly wallBottom: number;
  readonly wallTop: number;
}

/** Adds one piece of a wall, given its extent along the wall and its height. */
export type AddWallPiece = (
  along: readonly [from: number, to: number],
  height: readonly [bottom: number, top: number],
  surface: Surface,
) => void;

export interface DoorWall extends ShellOptions {
  readonly from: number;
  readonly to: number;
  /** Middle of each doorway, in ascending order. */
  readonly doors: readonly number[];
}

/**
 * A wall with doorways, cut into a grid of pieces. Neighbouring pieces share
 * whole edges, so the renderer can tell seams from real corners.
 */
export function buildDoorWall(add: AddWallPiece, wall: DoorWall): void {
  const { from, to, doors, wallBottom, wallTop } = wall;
  const solid = (start: number, end: number): void => {
    add([start, end], [wallBottom, DOOR_HEIGHT], 'wall');
    add([start, end], [DOOR_HEIGHT, wallTop], 'wall');
  };
  let start = from;
  for (const door of doors) {
    const left = door - DOOR_WIDTH / 2;
    const right = door + DOOR_WIDTH / 2;
    solid(start, left);
    add([left, right], [DOOR_HEIGHT, wallTop], 'wall');
    add([left, right], [wallBottom, 0], 'floor');
    start = right;
  }
  solid(start, to);
}

/** The four walls of a room, on the inside of its bounds, which end at z = 0. Floors are left to the room. */
export function buildShell(builder: RoomBuilder, { min, max }: Box, { wallBottom: bottom, wallTop: top }: ShellOptions): void {
  const t = WALL_THICKNESS;
  // Back, sides and front.
  builder.box([min[0], bottom, min[2]], [max[0], top, min[2] + t], 'wall');
  builder.box([min[0], bottom, min[2] + t], [min[0] + t, top, max[2]], 'wall');
  builder.box([max[0] - t, bottom, min[2] + t], [max[0], top, max[2]], 'wall');
  builder.box([min[0] + t, bottom, -t], [max[0] - t, top, 0], 'wall');
}
