import { DEGREES_PER_TURN } from '../geometry/geometry.config';
import type { Point, QuarterTurns } from '../geometry/geometry.types';
import { turnPoint } from '../geometry/turn';
import { PORTAL } from '../room/portal.config';
import { DOOR_HEIGHT, DOOR_WIDTH, FLOOR_THICKNESS, FREE_MOVEMENT, HUB_ID, WALL_THICKNESS } from '../room/room.config';
import { buildDoorWall } from '../room/room-shell';
import type { RoomBuilder, RoomDefinition } from '../room/room.types';
import {
  HUB_BOXES,
  HUB_BOX_SIGN_SIZE,
  HUB_BOX_SIZE,
  HUB_KEYS,
  HUB_KEYS_SIGN,
  HUB_KILL_Y,
  HUB_LEAST_HALF,
  HUB_MARGIN,
  HUB_MIST,
  HUB_SIGNS,
  HUB_SPAWN_BACK,
  HUB_WALL_HEIGHT,
  PORTAL_SIGN,
  PORTAL_SPACING,
  WALL_SIGN,
} from './hub.config';

type WallKind = keyof typeof HUB_SIGNS;

/** Turns that carry the north wall to the north, east, west and south side: ahead first, behind last. */
const SIDES = [0, 3, 1, 2] as const satisfies readonly QuarterTurns[];

interface HubWall {
  readonly sign: string;
  readonly turns: QuarterTurns;
  /** From left to right. */
  readonly rooms: readonly RoomDefinition[];
}

function kindOf({ mode }: RoomDefinition): WallKind {
  return mode ?? 'none';
}

/** One wall for each mode. Both the walls and the portals on them keep the order of the list. */
function wallsFor(rooms: readonly RoomDefinition[]): HubWall[] {
  const kinds = [...new Set(rooms.map(kindOf))];
  return SIDES.map((turns, side) => {
    const kind = kinds[side];
    if (kind === undefined) return { sign: '', turns, rooms: [] };
    return { sign: HUB_SIGNS[kind], turns, rooms: rooms.filter((room) => kindOf(room) === kind) };
  });
}

/** From the middle of the hall to a wall that has room for the portals of these two. */
function halfOf(walls: readonly HubWall[]): number {
  const most = Math.max(0, ...walls.map(({ rooms }) => rooms.length));
  return Math.max(HUB_LEAST_HALF, (most * PORTAL_SPACING) / 2 + HUB_MARGIN);
}

function isAcross({ turns }: HubWall): boolean {
  return turns % 2 === 0;
}

/** A wall with its portals, built as the north one and turned to where it stands. */
function buildWall(builder: RoomBuilder, { sign, turns, rooms }: HubWall, reach: number, out: number): void {
  const at = (x: number, y: number, z: number): Point => turnPoint([x, y, z], turns);
  const yaw = turns * DEGREES_PER_TURN;
  const inner = out - WALL_THICKNESS;
  const doors = rooms.map((_, index) => (index - (rooms.length - 1) / 2) * PORTAL_SPACING);
  buildDoorWall(
    ([x0, x1], [y0, y1], surface) => builder.box(at(x0, y0, -out), at(x1, y1, -inner), surface),
    {
      // Neighbouring walls share a corner column: each takes the one on its left.
      from: -reach,
      to: reach - WALL_THICKNESS,
      doors,
      wallBottom: -FLOOR_THICKNESS,
      wallTop: HUB_WALL_HEIGHT,
    },
  );
  if (sign !== '') builder.wallText(sign, { at: at(0, WALL_SIGN.y, -inner), yaw, size: WALL_SIGN.size });
  for (const [index, { id, title }] of rooms.entries()) {
    const x = doors[index] ?? 0;
    const face = -inner - PORTAL.recess;
    builder.box(at(x - DOOR_WIDTH / 2, 0, -out), at(x + DOOR_WIDTH / 2, DOOR_HEIGHT, face), 'wall');
    builder.portal({ to: id, at: at(x, 0, face), yaw });
    builder.wallText(title.toUpperCase(), { at: at(x, PORTAL_SIGN.y, -inner), yaw, size: PORTAL_SIGN.size });
  }
}

/** The hall where every room has a portal. It grows with the list. */
export function hubOf(rooms: readonly RoomDefinition[]): RoomDefinition {
  const walls = wallsFor(rooms);
  const halfX = halfOf(walls.filter(isAcross));
  const halfZ = halfOf(walls.filter((wall) => !isAcross(wall)));
  return {
    id: HUB_ID,
    title: 'Hub',
    goal: 'Walk into a portal.',
    hint: 'Every map has a portal back here.',
    settings: FREE_MOVEMENT,
    score: 'none',
    bounds: {
      min: [-halfX, -FLOOR_THICKNESS, -halfZ],
      max: [halfX, HUB_WALL_HEIGHT, halfZ],
    },
    killY: HUB_KILL_Y,
    mist: HUB_MIST,
    spawn: { at: [0, 0, halfZ - WALL_THICKNESS - HUB_SPAWN_BACK], yaw: 0 },
    build: (builder) => {
      const [x, z] = [halfX - WALL_THICKNESS, halfZ - WALL_THICKNESS];
      builder.box([-x, -FLOOR_THICKNESS, -z], [x, 0, z], 'floor');
      for (const wall of walls) {
        if (isAcross(wall)) buildWall(builder, wall, halfX, halfZ);
        else buildWall(builder, wall, halfZ, halfX);
      }
      builder.floorText(HUB_KEYS, { at: [0, 0, HUB_KEYS_SIGN.z], size: HUB_KEYS_SIGN.size });

      const half = HUB_BOX_SIZE / 2;
      for (const [index, { height, label }] of HUB_BOXES.entries()) {
        const left = (index - 1) * HUB_BOX_SIZE;
        builder.box([left - half, 0, -half], [left + half, height, half], 'block');
        builder.wallText(label, { at: [left, height / 2, half], size: HUB_BOX_SIGN_SIZE });
      }
    },
  };
}
