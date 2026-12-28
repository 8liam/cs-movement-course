import { describe, expect, it } from 'vitest';
import { FREE_MOVEMENT, KZT_MOVEMENT, KZ_MOVEMENT, SKZ_MOVEMENT } from '../room/room.config';
import type { MovementSettings } from '../room/room.types';
import { TICK_RATES } from '../storage/storage.config';
import { PLAIN_ROOM } from '../testing/fixtures';
import { roomSandbox } from '../testing/room-sandbox';
import type { Sandbox } from './sandbox';

const RUN_SPEED = 250;
const TOP_SPEED = 276.5;
/** The turn in degrees per second that SimpleKZ pays most for. */
const TURN = 90;

interface Runner {
  readonly sandbox: Sandbox;
  readonly ticks: (seconds: number, turn?: number) => void;
}

/** Running straight ahead at full speed. */
function running(rate: number, movement: MovementSettings = SKZ_MOVEMENT): Runner {
  const sandbox = roomSandbox(PLAIN_ROOM);
  sandbox.overrideMovement(movement);
  const { player } = sandbox;
  const ticks = (seconds: number, turn = 0): void => {
    for (let time = 0; time < seconds; time += 1 / rate) {
      player.yaw += turn / rate;
      sandbox.tick(1 / rate);
    }
  };
  player.input.forward = true;
  ticks(0.8);
  return { sandbox, ticks };
}

/** The speed after a hop that lands with this much. */
function speedAfterHop(rate: number, landing: number, movement: MovementSettings): number {
  const { sandbox: { player }, ticks } = running(rate, movement);
  player.input.jump = true;
  ticks(0.1);
  expect(player.onGround).toBe(false);
  player.input.forward = false;
  const factor = landing / player.horizontalSpeed;
  player.velocity.x *= factor;
  player.velocity.z *= factor;
  // Jump stays down, and a jump lasts about 0.75 seconds.
  ticks(0.8);
  return player.horizontalSpeed;
}

describe.each(TICK_RATES)('SimpleKZ at %i ticks', (rate) => {
  it('runs at 250 straight ahead, and faster in a turn with W alone', () => {
    const { sandbox: { player }, ticks } = running(rate);
    expect(player.horizontalSpeed).toBeCloseTo(RUN_SPEED, 1);
    ticks(0.7, TURN);
    expect(player.horizontalSpeed).toBeGreaterThan(TOP_SPEED - 3);
    expect(player.horizontalSpeed).toBeLessThan(TOP_SPEED + 0.1);
  });

  it('is over soon after the turn', () => {
    const { sandbox: { player }, ticks } = running(rate);
    ticks(0.7, TURN);
    ticks(0.7);
    expect(player.horizontalSpeed).toBeCloseTo(RUN_SPEED, 0);
  });

  // The table in docs/map-format.md has these.
  it.each([
    ['a fifth of the speed and 200', SKZ_MOVEMENT, 260],
    ['all of it with KZTimer', KZT_MOVEMENT, 300],
    ['286 with the clamp', KZ_MOVEMENT, 286],
    ['all of it on a bhop server', FREE_MOVEMENT, 300],
  ])('takes %s into the next hop from 300', (_what, movement, speed) => {
    expect(speedAfterHop(rate, 300, movement)).toBeCloseTo(speed, 0);
  });

  it('leaves nothing behind in the next mode, nor after a teleport', () => {
    const { sandbox, ticks } = running(rate);
    ticks(0.7, TURN);
    sandbox.reset('player');
    expect(sandbox.player.simpleKz).toMatchObject({ bonus: 0, boost: 1, yaw: sandbox.player.yaw });
    for (const movement of [KZT_MOVEMENT, FREE_MOVEMENT]) {
      sandbox.overrideMovement(movement);
      const { settings } = running(rate, movement).sandbox;
      expect(sandbox.settings).toEqual(settings);
      expect(sandbox.settings.simpleKz).toBe(false);
    }
  });
});
