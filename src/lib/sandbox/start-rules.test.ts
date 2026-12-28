import { HULL_HALF_WIDTH } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { SURF_PRESPEED } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { HOP_ROOM, SURF_ROOM } from '../testing/fixtures';
import { roomSandbox, tickUntil } from '../testing/room-sandbox';
import { TEST_DT } from '../testing/testing.config';
import type { Sandbox } from './sandbox';
import { HOP_SPEED, HOP_WINDOW } from './sandbox.config';

/** About what a run-up in a bend gives. */
const PRESTRAFE = 255;
const TOO_FAST = 320;

function standing(definition: RoomDefinition): Sandbox {
  const sandbox = roomSandbox(definition);
  tickUntil(sandbox, HOP_WINDOW * 2, () => false);
  expect(sandbox.player.onGround).toBe(true);
  expect(sandbox.run.phase).toBe('armed');
  return sandbox;
}

function jump(sandbox: Sandbox, speed: number): void {
  const { player } = sandbox;
  player.velocity.z = -speed;
  player.input.jump = true;
  sandbox.tick(TEST_DT);
  player.input.jump = false;
}

/** So close to the end of the start that one tick leads out of it. */
function moveToEdge({ player, room }: Sandbox): void {
  const [zone] = room.zones.start;
  if (zone === undefined) throw new Error('No start.');
  player.origin.z = zone.min[2] - HULL_HALF_WIDTH + 1;
}

/** Back into the start from outside, in the air. */
function flyIn(): Sandbox {
  const sandbox = standing(HOP_ROOM);
  const { player, room } = sandbox;
  const [zone] = room.zones.start;
  if (zone === undefined) throw new Error('No start.');
  Object.assign(player.origin, { y: player.origin.y + 60, z: zone.min[2] - HULL_HALF_WIDTH - 1 });
  Object.assign(player.velocity, { x: 0, y: 100, z: TOO_FAST });
  sandbox.tick(TEST_DT);
  expect(player.onGround).toBe(false);
  return sandbox;
}

describe('the start rules', () => {
  it('keep the speed of a run-up into one jump', () => {
    const sandbox = standing(HOP_ROOM);
    jump(sandbox, PRESTRAFE);
    expect(sandbox.player.onGround).toBe(false);
    expect(sandbox.player.horizontalSpeed).toBeGreaterThan(HOP_SPEED);
  });

  it('take the extra speed of a hop right after a landing', () => {
    const sandbox = standing(HOP_ROOM);
    const { player } = sandbox;
    jump(sandbox, 0);
    expect(tickUntil(sandbox, 2, () => player.onGround)).not.toBeNull();
    jump(sandbox, TOO_FAST);
    expect(player.onGround).toBe(false);
    expect(player.horizontalSpeed).toBeLessThanOrEqual(HOP_SPEED + 0.01);
  });

  describe('for a player who flies back into the start', () => {
    it('take the extra speed before the clock starts again', () => {
      const sandbox = flyIn();
      const { player, run } = sandbox;
      expect(run.phase).toBe('armed');
      expect(player.horizontalSpeed).toBeLessThanOrEqual(HOP_SPEED + 0.01);
      player.velocity.z = -TOO_FAST;
      sandbox.tick(TEST_DT);
      expect(run).toMatchObject({ phase: 'running', ticks: 1 });
      expect(player.onGround).toBe(false);
      expect(player.horizontalSpeed).toBeLessThanOrEqual(HOP_SPEED + 0.01);
    });

    it('leave a run-up alone after a landing and a short stand', () => {
      const sandbox = flyIn();
      const { player } = sandbox;
      Object.assign(player.velocity, { x: 0, y: 0, z: 0 });
      expect(tickUntil(sandbox, 2, () => player.onGround)).not.toBeNull();
      tickUntil(sandbox, HOP_WINDOW * 1.5, () => false);
      jump(sandbox, PRESTRAFE);
      expect(player.horizontalSpeed).toBeGreaterThan(HOP_SPEED);
    });
  });

  it('take nothing in the air from a jump off the spawn', () => {
    const sandbox = roomSandbox(HOP_ROOM);
    const { player } = sandbox;
    expect(tickUntil(sandbox, 2, () => player.onGround)).not.toBeNull();
    jump(sandbox, 0);
    expect(player.onGround).toBe(false);
    player.velocity.z = -TOO_FAST;
    sandbox.tick(TEST_DT);
    expect(sandbox.run.phase).toBe('armed');
    expect(player.horizontalSpeed).toBeGreaterThan(HOP_SPEED);
  });

  it('hold a surfer to the prespeed until the clock runs', () => {
    const sandbox = standing(SURF_ROOM);
    sandbox.player.velocity.z = -TOO_FAST;
    sandbox.tick(TEST_DT);
    expect(sandbox.player.horizontalSpeed).toBeLessThanOrEqual(SURF_PRESPEED + 0.01);
  });

  it('take the extra speed of a hop in the very tick that leaves the start', () => {
    const sandbox = standing(HOP_ROOM);
    const { player } = sandbox;
    jump(sandbox, 0);
    expect(tickUntil(sandbox, 2, () => player.onGround)).not.toBeNull();
    moveToEdge(sandbox);
    jump(sandbox, TOO_FAST);
    expect(player.onGround).toBe(false);
    expect(sandbox.run).toMatchObject({ phase: 'running', ticks: 1 });
    expect(player.horizontalSpeed).toBeLessThanOrEqual(HOP_SPEED + 0.01);
  });

  it('hold a surfer to the prespeed in the tick that leaves, and leave alone what the air gives after it', () => {
    const sandbox = standing(SURF_ROOM);
    const { player } = sandbox;
    jump(sandbox, SURF_PRESPEED);
    moveToEdge(sandbox);
    // Straight ahead at the limit, with a strafe to the side: a tick of that gains speed.
    const ahead = { x: 0, z: -SURF_PRESPEED };
    Object.assign(player.velocity, ahead);
    player.yaw = 0;
    player.input.left = true;
    sandbox.tick(TEST_DT);
    expect(sandbox.run).toMatchObject({ phase: 'running', ticks: 1 });
    expect(player.horizontalSpeed).toBeLessThanOrEqual(SURF_PRESPEED + 0.01);
    Object.assign(player.velocity, ahead);
    sandbox.tick(TEST_DT);
    expect(player.horizontalSpeed).toBeGreaterThan(SURF_PRESPEED + 0.5);
  });
});
