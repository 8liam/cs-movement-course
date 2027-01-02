import type { PlayerController } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { FREE_MOVEMENT, KSF_MOVEMENT, KZT_MOVEMENT, SKZ_MOVEMENT, STOCK_MOVEMENT } from '../../lib/room/room.config';
import { TICK_RATES } from '../../lib/room/room.config';
import { perSecond } from '../../lib/room/tick-rate';
import { PLAIN_ROOM } from '../../lib/testing/fixtures';
import { roomSandbox } from '../../lib/testing/room-sandbox';
import { Random } from '../moves/random';
import { bodyOf, copyBody } from './body';

const SECONDS = 8;
/** A copy is made this often, in ticks. */
const EVERY = 7;
/** A key changes about four times a second, and the mouse turns up to this many degrees a second. */
const CHANGES = 4;
const TURN = 120;

/** Runs, turns and hops at random, on W most of the time. */
function press({ input }: PlayerController, random: Random, rate: number): void {
  if (!random.chance(CHANGES / rate)) return;
  input.forward = random.chance(0.8);
  input.left = random.chance(0.3);
  input.right = !input.left && random.chance(0.3);
  input.jump = random.chance(0.4);
  input.duck = random.chance(0.1);
}

const MOVEMENTS = { free: FREE_MOVEMENT, kzt: KZT_MOVEMENT, skz: SKZ_MOVEMENT, stock: STOCK_MOVEMENT, ksf: KSF_MOVEMENT } as const;

describe.each(TICK_RATES)('a copy of a player at %i ticks', (rate) => {
  it.each(Object.entries(MOVEMENTS))('goes on in the same way: %s', (_name, movement) => {
    const [first, second] = [roomSandbox(PLAIN_ROOM), roomSandbox(PLAIN_ROOM)];
    for (const sandbox of [first, second]) sandbox.overrideMovement(movement);
    const [random, other] = [new Random(1), new Random(2)];
    const dt = 1 / perSecond(rate);
    let turn = 0;
    let onGround = 0;
    for (let tick = 0; tick < SECONDS * rate; tick++) {
      if (tick % EVERY === 0) {
        if (first.player.origin.y < 0) first.reset('player');
        // The other one does something else first. All of that has to be gone.
        for (let astray = 0; astray < EVERY; astray++) {
          press(second.player, other, rate);
          second.player.yaw += other.between(-TURN, TURN) * dt;
          second.player.tick(dt);
        }
        copyBody(second.player, bodyOf(first.player));
      }
      press(first.player, random, rate);
      if (random.chance(CHANGES / rate)) turn = random.between(-TURN, TURN) * dt;
      first.player.yaw += turn;
      second.player.yaw = first.player.yaw;
      Object.assign(second.player.input, first.player.input);
      for (const { player } of [first, second]) player.tick(dt);
      const { origin, velocity, duckFrac, kztPrestrafe, simpleKz } = first.player;
      expect(second.player).toMatchObject({ origin, velocity, duckFrac, kztPrestrafe, simpleKz });
      if (first.player.onGround) onGround++;
    }
    // Most of what there is to remember is about the ground and hops from it.
    expect(onGround).toBeGreaterThan(rate);
  });
});

it('has all that the boosts remember, also what seldom matters', () => {
  const { player } = roomSandbox(PLAIN_ROOM);
  const memory = {
    kztPrestrafe: { boost: 1.01, active: 1.02, turned: 3, still: 4, yaw: 5 },
    simpleKz: { bonus: 1, boost: 1.02, active: 1.03, landed: 1.04, turnRate: 5, still: 6, isTurningLeft: true, wasOnGround: true, sinceJump: 7, yaw: 8 },
  };
  expect(Object.keys(player.kztPrestrafe)).toEqual(Object.keys(memory.kztPrestrafe));
  expect(Object.keys(player.simpleKz)).toEqual(Object.keys(memory.simpleKz));
  expect(bodyOf({ ...bodyOf(player), ...memory })).toMatchObject(memory);
});
