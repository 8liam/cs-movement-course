import { FREE_MOVEMENT, WALL_THICKNESS, buildShell, rampPieces } from '../../../src/index';
import type { RoomBuilder, RoomDefinition } from '../../../src/index';
import { buildLedge } from '../../../src/lib/room/ledge';
import { DEPTH, HALF_WIDTH, HALL, KILL_Y, LADDER, MIST, POOL, SIGN, START, TOWER, ZONE_HEIGHT } from './sample.config';
import { DECK, FINISH_PAD, HOP_LEDGES, SURF_RAMP, Z } from './sample.layout';

const BOUNDS: RoomDefinition['bounds'] = {
  min: [-HALF_WIDTH, HALL.bottom, HALL.end],
  max: [HALF_WIDTH, HALL.top, 0],
};

function buildStart(builder: RoomBuilder): void {
  const { halfWidth, length } = START;
  builder.box([-halfWidth, -DEPTH, -length], [halfWidth, 0, -WALL_THICKNESS], 'start');
  builder.zone('start', [-halfWidth, 0, -length], [halfWidth, ZONE_HEIGHT, -WALL_THICKNESS]);
  builder.floorText('START', { at: [0, 0, -length / 2], size: SIGN.start });
}

function buildPool(builder: RoomBuilder): void {
  const { halfWidth, wall, floor, bed, surface } = POOL;
  buildLedge(builder, DECK);
  builder.floorText('SWIM', { at: [0, 0, (Z.deckNear + Z.poolNear) / 2], size: SIGN.small });
  builder.box([-halfWidth, floor, Z.towerNear], [halfWidth, bed, Z.poolNear], 'floor');
  for (const side of [-1, 1]) {
    builder.box([side * halfWidth, floor, Z.towerNear], [side * (halfWidth + wall), 0, Z.poolNear], 'wall');
  }
  builder.water([-halfWidth, bed, Z.towerNear], [halfWidth, surface, Z.poolNear]);
}

function buildTower(builder: RoomBuilder): void {
  const side = POOL.halfWidth + POOL.wall;
  builder.box([-side, POOL.floor, Z.towerFar], [side, TOWER.top, Z.towerNear], 'wall');
  builder.ladder([-LADDER.halfWidth, LADDER.bottom, Z.towerNear], [LADDER.halfWidth, TOWER.top, Z.towerNear + LADDER.depth]);
  builder.floorText('SURF\nhold A, look along the ramp', { at: [0, TOWER.top, (Z.towerNear + Z.towerFar) / 2], size: SIGN.small });
}

function buildFinish(builder: RoomBuilder): void {
  const { x, z, top } = FINISH_PAD;
  buildLedge(builder, FINISH_PAD);
  builder.zone('finish', [x[0], top, z[0]], [x[1], top + ZONE_HEIGHT, z[1]]);
  builder.floorText('FINISH', { at: [0, top, (z[0] + z[1]) / 2], size: SIGN.finish, tone: 'paper' });
}

/** A bit of everything: hops, water, a ladder and a surf ramp. */
export const SAMPLE_ROOM: RoomDefinition = {
  id: 'sample',
  title: 'Sample',
  goal: 'Hop, swim, climb and surf to the finish.',
  hint: 'Hold SPACE to keep hopping.\nIn the air, turn the mouse the way you strafe.',
  settings: FREE_MOVEMENT,
  score: 'time',
  mode: 'bhop',
  bounds: BOUNDS,
  killY: KILL_Y,
  mist: MIST,
  spawn: { at: [0, 0, START.spawnZ], yaw: 0 },
  build: (builder) => {
    buildShell(builder, BOUNDS, { wallBottom: HALL.bottom, wallTop: HALL.top });
    buildStart(builder);
    for (const ledge of HOP_LEDGES) buildLedge(builder, ledge);
    buildPool(builder);
    buildTower(builder);
    for (const { points, ruling } of rampPieces(SURF_RAMP)) builder.slope(points, ruling);
    buildFinish(builder);
  },
};
