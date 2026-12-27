import { vec3 } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { HALF_TURN } from '../geometry/geometry.config';
import type { Box } from '../geometry/geometry.types';
import { buildRoom } from '../map/map';
import { DOOR_WIDTH, HUB_ID } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { SPAWN_LIFT } from '../sandbox/sandbox.config';
import { findFlicker } from './flicker';
import { mashKeys } from './fuzz';
import { roomSandbox } from './room-sandbox';
import { FUZZ_SEEDS, TEST_DT } from './testing.config';
import { findTraps } from './traps';

const MINS = vec3(-16, 0, -16);
const MAXS = vec3(16, 72, 16);

function inside(inner: Box, outer: Box): boolean {
  return ([0, 1, 2] as const).every(
    (axis) => inner.min[axis] >= outer.min[axis] && inner.max[axis] <= outer.max[axis],
  );
}

function touches(a: Box, b: Box): boolean {
  return ([0, 1, 2] as const).every((axis) => a.min[axis] <= b.max[axis] && a.max[axis] >= b.min[axis]);
}

/** The checks every room has to pass, whatever is in it. */
export function describeRoom(definition: RoomDefinition): void {
  describe(`${definition.id}: room basics`, () => {
    const sandbox = roomSandbox(definition);
    const { room } = sandbox;

    it('keeps everything inside its bounds', () => {
      const parts = [...room.solids, ...room.ladders, ...room.water];
      for (const { brush } of parts) {
        const box: Box = {
          min: [brush.min.x, brush.min.y, brush.min.z],
          max: [brush.max.x, brush.max.y, brush.max.z],
        };
        expect(inside(box, room.bounds), JSON.stringify(box)).toBe(true);
      }
    });

    it('spawns the player in free space, on the ground, inside the start zone', () => {
      const [x, y, z] = room.spawn.at;
      expect(room.world.isPositionFree(vec3(x, y + SPAWN_LIFT, z), MINS, MAXS)).toBe(true);
      const fresh = roomSandbox(definition);
      for (let tick = 0; tick < 64; tick++) fresh.tick(TEST_DT);
      expect(fresh.player.onGround).toBe(true);
      expect(Math.abs(fresh.player.origin.y - y)).toBeLessThan(SPAWN_LIFT);
      if (definition.score === 'time') expect(fresh.run.phase).toBe('armed');
    });

    it('has portals to walk into beside a hub, and none without one', () => {
      if (definition.id !== HUB_ID) expect(room.portals).toEqual([]);
      const { portals, world } = definition.id === HUB_ID ? room : buildRoom(definition, true);
      const side = DOOR_WIDTH / 2 - MAXS.x - 1;
      for (const { at, yaw, exit, zone, to } of portals) {
        const [x, y, z] = exit.at;
        expect(world.isPositionFree(vec3(x, y + SPAWN_LIFT, z), MINS, MAXS), `out of ${to}`).toBe(true);
        const turn = (yaw * Math.PI) / HALF_TURN;
        for (const aside of [-side, 0, side]) {
          const [dx, dz] = [Math.cos(turn) * aside, -Math.sin(turn) * aside];
          const end = vec3(at[0] + dx, y + SPAWN_LIFT, at[2] + dz);
          const { endPos } = world.trace(vec3(x + dx, y + SPAWN_LIFT, z + dz), end, MINS, MAXS);
          const hull: Box = {
            min: [endPos.x + MINS.x, endPos.y, endPos.z + MINS.z],
            max: [endPos.x + MAXS.x, endPos.y + MAXS.y, endPos.z + MAXS.z],
          };
          expect(touches(hull, zone), `into ${to}`).toBe(true);
        }
      }
    });

    it('has no overlapping faces that would flicker, with a hub or without', () => {
      expect(findFlicker(room)).toEqual([]);
      expect(findFlicker(buildRoom(definition, true))).toEqual([]);
    });

    it('has no spot the player cannot leave', () => {
      expect(findTraps(room)).toEqual([]);
    });

    it.each(FUZZ_SEEDS)('survives key mashing (seed %i)', (seed) => {
      const report = mashKeys(roomSandbox(definition), seed);
      expect(report.valid).toBe(true);
      expect(report.embedded).toBe(0);
      expect(report.lowestY).toBeGreaterThan(definition.killY - 64);
    });
  });
}
