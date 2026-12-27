import { hopRoom } from '../room/hop-course';
import { layHopPath } from '../room/hop-path';
import { FINISH } from '../room/hop-path.config';
import { FREE_MOVEMENT, KZT_MOVEMENT } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { laySurfLevel } from '../room/surf-line';
import type { SurfStagePlan } from '../room/surf-line.types';

const HALF = 2000;
const HALL_HEIGHT = 512;

/** Nothing but floor, without a start or a finish. */
export const PLAIN_ROOM: RoomDefinition = {
  id: 'plain',
  title: 'Plain',
  goal: 'Run.',
  hint: 'Nothing here.',
  settings: FREE_MOVEMENT,
  score: 'none',
  bounds: { min: [-HALF, -16, -HALF], max: [HALF, HALL_HEIGHT, HALF] },
  killY: -256,
  mist: { top: -256, bottom: -512 },
  spawn: { at: [0, 0, 0], yaw: 0 },
  build: (builder) => builder.box([-HALF, -16, -HALF], [HALF, 0, HALF], 'floor'),
};

/** Straight ahead from the start to the finish. */
export const DASH_ROOM: RoomDefinition = {
  ...PLAIN_ROOM,
  id: 'dash',
  score: 'time',
  build: (builder) => {
    PLAIN_ROOM.build(builder);
    builder.zone('start', [-100, 0, -100], [100, 100, 100]);
    builder.zone('finish', [-100, 0, -500], [100, 100, -400]);
  },
};

const PAD = {
  ahead: [0, 400],
  right: [-300, 300],
  up: [-32, 0],
  trigger: { ahead: [0, 400], right: [-500, 500], up: [0, 900] },
} as const satisfies SurfStagePlan['pad'];

/** One bent ramp, open on top. */
function stage(name: string, turn: number): SurfStagePlan {
  return {
    name,
    sections: [
      { at: [0, 0, 0], ramps: [{ at: [100, -200, 100], face: 'right', length: 1000, fall: 0.1, turn, width: 500, steepness: 1.4, isOpen: true }] },
      { at: [1500, 0, -900] },
    ],
    pad: PAD,
  };
}

export const SURF = laySurfLevel({
  startSign: 'START',
  stages: [stage('ONE', 0), stage('TWO', 15), { ...stage('THREE', -15), warp: { at: [3000, 0, -400], yaw: 90 } }, stage('FOUR', 0)],
});

/** Four stages, with a gate at the end of the third. */
export const SURF_ROOM: RoomDefinition = {
  ...SURF.room,
  id: 'surf-line',
  title: 'Surf line',
  goal: 'Ride.',
  hint: 'Hold A or D into the ramp.',
  mode: 'surf',
};

const HOPS = layHopPath({ at: [0, 0, -320], yaw: 0 }, [
  { kind: 'block', name: 'one', gap: 120, width: 128, length: 128 },
  { kind: 'block', name: 'two', gap: 120, aside: 32, rise: 16, turn: 90, width: 128, length: 128, stage: 'TURN' },
  { kind: 'ladder', name: 'ladder', gap: 96, rise: 16, width: 64, height: 200, frame: 32, turn: 90 },
  { kind: 'block', name: FINISH, gap: 80, rise: 100, width: 192, length: 192 },
]);

/** Blocks, a turn, a ladder and two stages. */
export const HOP_ROOM: RoomDefinition = {
  ...hopRoom({ start: { length: 320, halfWidth: 160, spawnZ: -80 }, sign: 'START', path: HOPS }),
  id: 'hop-line',
  title: 'Hop line',
  goal: 'Hop.',
  hint: 'Hold SPACE.',
  settings: KZT_MOVEMENT,
  score: 'time',
  mode: 'kz',
  checkpoints: true,
};

/** One jump, scored by how far it goes. */
export const DISTANCE_ROOM: RoomDefinition = { ...PLAIN_ROOM, id: 'distance', title: 'Distance', score: 'distance' };
