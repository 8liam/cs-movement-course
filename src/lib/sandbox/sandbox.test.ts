import { describe, expect, it } from 'vitest';
import { courseRooms } from '../hub/course-rooms';
import { buildMap } from '../map/map';
import { STOCK_MOVEMENT } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { DISTANCE_ROOM, HOP_ROOM, PLAIN_ROOM, SURF_ROOM } from '../testing/fixtures';
import { roomSandbox, tickUntil } from '../testing/room-sandbox';
import { TEST_DT } from '../testing/testing.config';
import { Sandbox } from './sandbox';
import type { SandboxEvents } from './sandbox.types';

type ScoreEvent = Parameters<NonNullable<SandboxEvents['onScore']>>[0];

const IDLE = { phase: 'idle', ticks: 0, teleports: 0, stage: 0, falls: 0, splits: [] } as const;

describe('Sandbox', () => {
  it('ends a run when the movement settings change under it', () => {
    const sandbox = roomSandbox(HOP_ROOM);
    sandbox.player.input.forward = true;
    expect(tickUntil(sandbox, 5, ({ seconds }) => seconds > 0.1)).not.toBeNull();
    sandbox.overrideMovement(STOCK_MOVEMENT);
    expect(sandbox.run).toEqual(IDLE);
    // A run begins on the spawn, so that is where the next one waits.
    expect(sandbox.player.origin.z).toBe(HOP_ROOM.spawn.at[2]);
  });

  it('scores a level jump in a distance room', () => {
    const scores: ScoreEvent[] = [];
    const sandbox = roomSandbox(DISTANCE_ROOM, { onScore: (event) => scores.push(event) });
    const { player } = sandbox;
    player.input.forward = true;
    tickUntil(sandbox, 1, () => false);
    player.input.jump = true;
    sandbox.tick(TEST_DT);
    player.input.jump = false;
    expect(tickUntil(sandbox, 2, () => player.onGround)).not.toBeNull();
    expect(scores).toMatchObject([{ roomId: 'distance', falls: 0, teleports: 0 }]);
    expect(scores[0]?.value).toBeGreaterThan(200);
  });

  it('does not score a jump that began in another room', () => {
    const scores: ScoreEvent[] = [];
    const sandbox = new Sandbox(buildMap(courseRooms([DISTANCE_ROOM, PLAIN_ROOM])), {
      onScore: (event) => scores.push(event),
    });
    const { player } = sandbox;
    const { exit, yaw } = sandbox.room.portals.find(({ to }) => to === DISTANCE_ROOM.id) ?? {};
    if (exit === undefined || yaw === undefined) throw new Error('No portal.');
    // In the hub, facing the portal and much too fast.
    const [x, , z] = exit.at;
    Object.assign(player.origin, { x, z });
    player.yaw = yaw;
    for (let tick = 0; tick < 8; tick++) sandbox.tick(TEST_DT);
    expect(player.onGround).toBe(true);
    const heading = (yaw * Math.PI) / 180;
    Object.assign(player.velocity, { x: -500 * Math.sin(heading), z: -500 * Math.cos(heading) });
    player.input.jump = true;
    sandbox.tick(TEST_DT);
    player.input.jump = false;
    expect(sandbox.jumps.state.takeoffs).toBe(1);
    expect(tickUntil(sandbox, 2, ({ room }) => room.definition.id === DISTANCE_ROOM.id)).not.toBeNull();
    expect(tickUntil(sandbox, 2, () => sandbox.player.onGround)).not.toBeNull();
    expect(scores).toEqual([]);
  });
});

const SECONDS = 20;

/** Where the player is after every tick of the same hands on the same keys. */
function play(sandbox: Sandbox): { path: number[]; surfed: boolean; falls: number } {
  const path: number[] = [];
  let surfed = false;
  let falls = 0;
  let last = 0;
  for (let tick = 0; tick * TEST_DT < SECONDS; tick++) {
    const { player } = sandbox;
    const time = tick * TEST_DT;
    const isLeft = Math.floor(time * 2) % 2 === 0;
    Object.assign(player.input, { forward: true, jump: time % 3 > 1, duck: time % 5 > 4, left: isLeft, right: !isLeft });
    player.yaw += isLeft ? 0.3 : -0.3;
    sandbox.tick(TEST_DT);
    const { origin, velocity, onGround, surfing } = sandbox.player;
    path.push(origin.x, origin.y, origin.z, velocity.x, velocity.y, velocity.z);
    surfed ||= surfing;
    if (onGround && origin.z > last + 100) falls++;
    last = origin.z;
  }
  return { path, surfed, falls };
}

describe('a room has a world of its own', () => {
  const rooms = [PLAIN_ROOM, HOP_ROOM, SURF_ROOM];

  it.each(rooms.map((room): [string, RoomDefinition] => [room.id, room]))(
    'so the same keys in %s end in exactly the same place alone and in a course of three',
    (id, room) => {
      const alone = play(roomSandbox(room));
      const sandbox = new Sandbox(buildMap(courseRooms(rooms)));
      // Somewhere else first, so that nothing is left over from there either.
      for (const { id: other } of rooms) {
        sandbox.enterRoom(other);
        play(sandbox);
      }
      sandbox.enterRoom(id);
      const beside = play(sandbox);
      expect(sandbox.room.definition.id).toBe(id);
      expect(beside.path.length).toBe(alone.path.length);
      expect(beside.path.findIndex((value, index) => value !== alone.path[index])).toBe(-1);
      if (room === SURF_ROOM) expect(alone.surfed).toBe(true);
    },
  );

  it('and a run repeats after a restart', () => {
    const sandbox = roomSandbox(SURF_ROOM);
    const first = play(sandbox);
    sandbox.reset('player');
    expect(play(sandbox).path.findIndex((value, index) => value !== first.path[index])).toBe(-1);
  });
});
