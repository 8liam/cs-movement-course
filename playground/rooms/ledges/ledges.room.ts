import { FLOOR_THICKNESS, KZ_MOVEMENT, WALL_THICKNESS, buildShell } from '../../../src/index';
import type { RoomDefinition } from '../../../src/index';
import { buildLedge } from '../../../src/lib/room/ledge';
import { HALL, KILL_Y, LEDGES, MIST, SIGN, START, ZONE_HEIGHT } from './ledges.config';

const BOUNDS: RoomDefinition['bounds'] = {
  min: [-HALL.halfWidth, -FLOOR_THICKNESS, HALL.end],
  max: [HALL.halfWidth, HALL.top, 0],
};

/** Three duck jumps, to have a second map and so a hub. */
export const LEDGES_ROOM: RoomDefinition = {
  id: 'ledges',
  title: 'Ledges',
  goal: 'Climb to the top.',
  hint: 'Jump, then hold C to pull your legs up.\n1 sets a checkpoint, 2 goes back to it.',
  settings: KZ_MOVEMENT,
  score: 'time',
  mode: 'kz',
  checkpoints: true,
  bounds: BOUNDS,
  killY: KILL_Y,
  mist: MIST,
  spawn: { at: [0, 0, START.spawnZ], yaw: 0 },
  build: (builder) => {
    buildShell(builder, BOUNDS, { wallBottom: -FLOOR_THICKNESS, wallTop: HALL.top });
    const inner = HALL.halfWidth - WALL_THICKNESS;
    builder.box([-inner, -FLOOR_THICKNESS, -START.length], [inner, 0, -WALL_THICKNESS], 'start');
    builder.box([-inner, -FLOOR_THICKNESS, HALL.end + WALL_THICKNESS], [inner, 0, -START.length], 'floor');
    builder.zone('start', [-inner, 0, -START.length], [inner, ZONE_HEIGHT, -WALL_THICKNESS]);
    builder.floorText('START', { at: [0, 0, -START.length / 2], size: SIGN.start });
    for (const ledge of LEDGES) buildLedge(builder, ledge);
    const last = LEDGES.at(-1);
    if (last === undefined) return;
    const { x, z, top } = last;
    builder.zone('finish', [x[0], top, z[0]], [x[1], top + ZONE_HEIGHT, z[1]]);
    builder.floorText('FINISH', { at: [0, top, (z[0] + z[1]) / 2], size: SIGN.finish, tone: 'paper' });
  },
};
