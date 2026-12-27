import { describe, expect, it } from 'vitest';
import { buildMap } from '../map/map';
import type { BuiltPortal } from '../map/map.types';
import { HUB_ID } from '../room/room.config';
import type { RoomId } from '../room/room.types';
import { Sandbox } from '../sandbox/sandbox';
import { TEST_DT } from '../testing/testing.config';
import { tickUntil } from '../testing/room-sandbox';
import { DISTANCE_ROOM, HOP_ROOM, SURF_ROOM } from '../testing/fixtures';
import { courseRooms } from './course-rooms';

const rooms = [HOP_ROOM, SURF_ROOM, { ...HOP_ROOM, id: 'hop-again' }];
const map = buildMap(courseRooms(rooms));

function portalTo(sandbox: Sandbox, id: RoomId): BuiltPortal {
  const portal = sandbox.room.portals.find(({ to }) => to === id);
  if (portal === undefined) throw new Error(`No portal to "${id}".`);
  return portal;
}

/** Puts the player where someone would come out of it, but looking at it. */
function standBefore({ player }: Sandbox, { exit, yaw }: BuiltPortal): void {
  const [x, y, z] = exit.at;
  for (const spot of [player.origin, player.currPos]) Object.assign(spot, { x, y: y + 1, z });
  player.yaw = yaw;
}

describe('courseRooms', () => {
  it('leaves one map alone, with no hub', () => {
    expect(courseRooms([HOP_ROOM])).toEqual([HOP_ROOM]);
    const [room, ...others] = buildMap(courseRooms([HOP_ROOM])).rooms;
    expect(others).toEqual([]);
    expect(room?.portals).toEqual([]);
  });

  it('builds a map the same alone and beside others', () => {
    const [alone] = buildMap(courseRooms([HOP_ROOM])).rooms;
    expect(map.rooms.find(({ definition }) => definition === HOP_ROOM)).toEqual(alone);
  });

  it('puts a hub in front of two, and leaves their order alone', () => {
    expect(courseRooms([SURF_ROOM, HOP_ROOM]).map(({ id }) => id)).toEqual([HUB_ID, SURF_ROOM.id, HOP_ROOM.id]);
  });

  it('makes nothing of nothing', () => {
    expect(courseRooms([])).toEqual([]);
  });

  it('says so when an id is taken', () => {
    expect(() => courseRooms([{ ...HOP_ROOM, id: HUB_ID }])).toThrow('"hub"');
    expect(() => buildMap([HOP_ROOM, DISTANCE_ROOM, HOP_ROOM])).toThrow('"hop-line"');
  });
});

describe('a course with a hub', () => {
  it('has a portal in the hub for every room', () => {
    const portals = map.rooms[0]?.portals.map(({ to }) => to) ?? [];
    expect(portals.toSorted()).toEqual(rooms.map(({ id }) => id).toSorted());
  });

  it.each(rooms.map((definition) => [definition.id, definition] as const))(
    'walks from the hub into %s, gets its settings, and comes back out of the same portal',
    (id, definition) => {
      const reached: string[] = [];
      const sandbox = new Sandbox(map, { onReset: (room, reason) => reached.push(`${room.definition.id} ${reason}`) });
      const portal = portalTo(sandbox, id);
      standBefore(sandbox, portal);
      sandbox.player.input.forward = true;
      expect(tickUntil(sandbox, 2, () => sandbox.room.definition.id === id)).not.toBeNull();
      expect(sandbox.settings.airAccelerate).toBe(definition.settings.airAccelerate);
      expect(sandbox.settings.autobhop).toBe(definition.settings.autobhop);
      expect(sandbox.settings.bhopSpeedClamp).toBe(definition.settings.bhopSpeedClamp);
      expect(sandbox.settings.noPrestrafe).toBe(definition.settings.prestrafe !== 'free');
      expect(sandbox.settings.stamina.enabled).toBe(definition.settings.stamina);
      expect(sandbox.player.origin.x).toBe(sandbox.room.spawn.at[0]);
      expect(sandbox.player.origin.z).toBe(sandbox.room.spawn.at[2]);

      expect(sandbox.returnToHub()).toBe(true);
      expect(sandbox.room.definition.id).toBe(HUB_ID);
      expect(sandbox.player.origin.x).toBeCloseTo(portal.exit.at[0]);
      expect(sandbox.player.origin.z).toBeCloseTo(portal.exit.at[2]);
      expect(reached).toEqual([`${id} portal`, `${HUB_ID} teleport`]);
    },
  );

  it('does nothing to someone who backs into a portal', () => {
    const sandbox = new Sandbox(map);
    standBefore(sandbox, portalTo(sandbox, SURF_ROOM.id));
    sandbox.player.yaw += 180;
    sandbox.player.input.back = true;
    expect(tickUntil(sandbox, 2, () => sandbox.room.definition.id !== HUB_ID)).toBeNull();
  });

  it('has no way back to a hub that is not there, or from the hub to itself', () => {
    expect(new Sandbox(buildMap([HOP_ROOM])).returnToHub()).toBe(false);
    expect(new Sandbox(map).returnToHub()).toBe(false);
  });

  it('jumps to every room and lands on its spawn', () => {
    const sandbox = new Sandbox(map);
    for (const { definition } of map.rooms) {
      sandbox.enterRoom(definition.id);
      for (let tick = 0; tick < 32; tick++) sandbox.tick(TEST_DT);
      const [x, y, z] = sandbox.room.spawn.at;
      const { origin, onGround } = sandbox.player;
      expect(Math.hypot(origin.x - x, origin.y - y, origin.z - z)).toBeLessThan(1);
      expect(onGround).toBe(true);
    }
  });

  it('brings back a player who leaves the map', () => {
    const sandbox = new Sandbox(map);
    sandbox.player.origin.x = 90_000;
    sandbox.tick(TEST_DT);
    const [x] = sandbox.room.spawn.at;
    expect(sandbox.player.origin.x).toBe(x);
  });
});
