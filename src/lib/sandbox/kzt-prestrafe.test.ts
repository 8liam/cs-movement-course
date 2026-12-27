import { KZT_SETTINGS } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { FREE_MOVEMENT, KZT_MOVEMENT } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';
import { TICK_RATES } from '../storage/storage.config';
import { PLAIN_ROOM } from '../testing/fixtures';
import { roomSandbox } from '../testing/room-sandbox';
import type { Sandbox } from './sandbox';

const KZT_HOP_SPEED = KZT_SETTINGS.maxJumpSpeed ?? 0;
const RUN_SPEED = 250;
const TOP_SPEED = 276;
/** A steady turn a hand can do, in degrees per second. */
const TURN = 80;

function running(rate: number): { sandbox: Sandbox; ticks: (seconds: number, turn?: number) => void; lean: () => void } {
  const sandbox = roomSandbox(PLAIN_ROOM);
  sandbox.overrideMovement(KZT_MOVEMENT);
  const { player } = sandbox;
  const ticks = (seconds: number, turn = 0): void => {
    for (let time = 0; time < seconds; time += 1 / rate) {
      player.yaw += turn / rate;
      sandbox.tick(1 / rate);
    }
  };
  player.input.forward = true;
  ticks(1);
  /** W and A push halfway between the two, so the view swings the other way to keep the direction. */
  const lean = (): void => {
    player.input.left = true;
    player.yaw -= 45;
    ticks(0.1, TURN);
  };
  return { sandbox, ticks, lean };
}

/** A ladder at the back of the same floor, with the player in front of it. */
const LADDER: RoomDefinition = {
  ...PLAIN_ROOM,
  build: (builder) => {
    PLAIN_ROOM.build(builder);
    builder.ladder([-32, 0, -48], [32, 448, -40]);
  },
};
const STOCK_CLIMB = 156;
const KZT_CLIMB = 200;

describe.each(TICK_RATES)('ladders at %i ticks', (rate) => {
  it.each([
    [KZT_MOVEMENT, KZT_CLIMB],
    [FREE_MOVEMENT, STOCK_CLIMB],
  ])('are climbed at the speed of the mode', (movement, speed) => {
    const sandbox = roomSandbox(LADDER);
    // From the other mode, so that neither is only the default.
    sandbox.overrideMovement(movement === KZT_MOVEMENT ? FREE_MOVEMENT : KZT_MOVEMENT);
    sandbox.overrideMovement(movement);
    sandbox.player.input.forward = true;
    for (let time = 0; time < 1; time += 1 / rate) sandbox.tick(1 / rate);
    expect(sandbox.player.onLadder).toBe(true);
    expect(sandbox.player.velocity.y).toBeCloseTo(speed, 6);
  });
});

describe.each(TICK_RATES)('the KZTimer prestrafe at %i ticks', (rate) => {
  it('runs at 250 straight ahead', () => {
    expect(running(rate).sandbox.player.horizontalSpeed).toBeCloseTo(RUN_SPEED, 1);
  });

  it('gets to 276 in about half a second of turning with the key of that side', () => {
    const { sandbox, ticks, lean } = running(rate);
    lean();
    ticks(0.4, TURN);
    expect(sandbox.player.horizontalSpeed).toBeGreaterThan(TOP_SPEED - 2);
    expect(sandbox.player.horizontalSpeed).toBeLessThan(TOP_SPEED + 0.1);
  });

  it('gives nothing for the key of the other side', () => {
    const { sandbox, ticks } = running(rate);
    sandbox.player.input.right = true;
    ticks(0.4, TURN);
    expect(sandbox.player.horizontalSpeed).toBeLessThan(RUN_SPEED + 0.1);
  });

  it('is over soon after the turn', () => {
    const { sandbox, ticks, lean } = running(rate);
    lean();
    ticks(0.45, TURN);
    ticks(0.1);
    expect(sandbox.player.horizontalSpeed).toBeGreaterThan(RUN_SPEED + 10);
    ticks(0.3);
    expect(sandbox.player.horizontalSpeed).toBeCloseTo(RUN_SPEED, 0);
  });

  it('takes the speed into a jump, and cuts hops at 380', () => {
    const { sandbox, ticks, lean } = running(rate);
    const { player } = sandbox;
    lean();
    ticks(0.45, TURN);
    player.input.jump = true;
    ticks(0.02);
    expect(player.onGround).toBe(false);
    expect(player.horizontalSpeed).toBeGreaterThan(TOP_SPEED - 5);
    player.velocity.x *= 2;
    player.velocity.z *= 2;
    player.input.left = false;
    player.input.forward = false;
    ticks(0.8);
    expect(player.horizontalSpeed).toBeGreaterThan(KZT_HOP_SPEED - 30);
    expect(player.horizontalSpeed).toBeLessThan(KZT_HOP_SPEED + 1);
  });
});
