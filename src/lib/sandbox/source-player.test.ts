import { describe, expect, it } from 'vitest';
import { FREE_MOVEMENT, KSF_MOVEMENT, KZT_MOVEMENT } from '../room/room.config';
import type { MovementSettings } from '../room/room.types';
import { perSecond } from '../room/tick-rate';
import { PLAIN_ROOM } from '../testing/fixtures';
import { roomSandbox } from '../testing/room-sandbox';
import type { Sandbox } from './sandbox';

const DT = 1 / perSecond(66);

function standing(movement: MovementSettings): Sandbox {
  const sandbox = roomSandbox(PLAIN_ROOM);
  sandbox.overrideMovement(movement);
  for (let tick = 0; tick < 66; tick++) sandbox.tick(DT);
  expect(sandbox.player.onGround).toBe(true);
  return sandbox;
}

/** How far the feet get up in a jump, when duck is pressed in the air. */
function highest(movement: MovementSettings): number {
  const sandbox = standing(movement);
  const { player } = sandbox;
  const from = player.origin.y;
  let top = 0;
  player.input.jump = true;
  sandbox.tick(DT);
  Object.assign(player.input, { jump: false, duck: true });
  while (!player.onGround) {
    sandbox.tick(DT);
    top = Math.max(top, player.origin.y - from);
  }
  return top;
}

describe('the player of Counter-Strike: Source', () => {
  it('takes a tick of 15 ms at 66', () => {
    expect(DT).toBe(0.015);
  });

  it('is 62 units tall and 45 ducked', () => {
    const { player } = standing(KSF_MOVEMENT);
    const top = (): number => player.maxs.y - player.mins.y;
    expect(top()).toBe(62);
    player.input.duck = true;
    for (let tick = 0; tick < 66; tick++) player.tick(DT);
    expect(top()).toBe(45);
  });

  it('gets its feet half the difference higher with a duck in the air', () => {
    // Half of 62 less 45 is 8.5, and it is 9 in CS:GO.
    expect(highest(KSF_MOVEMENT)).toBeCloseTo(63, 0);
    expect(highest(FREE_MOVEMENT) - highest(KSF_MOVEMENT)).toBeCloseTo(0.5, 1);
  });

  it('leaves nothing behind for the next map', () => {
    const sandbox = standing(KSF_MOVEMENT);
    const { settings } = sandbox;
    expect(settings).toMatchObject({ game: 'css', airAccelerate: 150, friction: 4, accelerate: 10 });
    for (const movement of [FREE_MOVEMENT, KZT_MOVEMENT]) {
      const fresh = standing(movement).settings;
      sandbox.overrideMovement(KSF_MOVEMENT);
      sandbox.overrideMovement(movement);
      expect(settings).toEqual(fresh);
    }
  });
});
