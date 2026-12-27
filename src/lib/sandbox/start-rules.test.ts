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

  it('hold a surfer to the prespeed until the clock runs', () => {
    const sandbox = standing(SURF_ROOM);
    sandbox.player.velocity.z = -TOO_FAST;
    sandbox.tick(TEST_DT);
    expect(sandbox.player.horizontalSpeed).toBeLessThanOrEqual(SURF_PRESPEED + 0.01);
  });
});
