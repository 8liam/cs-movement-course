import type { PlayerController } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { layMap } from '../map-file/lay-map';
import { mapHash } from '../map-file/map-hash';
import { playReplay } from '../replay/play-replay';
import { decodeReplay } from '../replay/replay-codec';
import { ReplayPlayer } from '../replay/replay-player';
import { RunChecksum } from '../replay/run-checksum';
import { FREE_MOVEMENT, STOCK_MOVEMENT, TICK_RATES } from '../room/room.config';
import type { MovementSettings, TickRate } from '../room/room.types';
import { strafeTo } from '../testing/air-hand';
import { FIXTURE_RUNS } from '../testing/fixture-runs';
import { PLAIN_ROOM, SURF, SURF_ROOM } from '../testing/fixtures';
import { FIXTURE_TEXTS, mustRead } from '../testing/map-files';
import { roomSandbox } from '../testing/room-sandbox';
import { hintFor } from './jump-hint';
import { StrafeTrainer, bestSpeed, shareOf, syncOf } from './strafe-trainer';
import type { JumpStrafes } from './strafe-trainer.types';

/** What a hand does before a tick in the air, counted from 0. */
type Hand = (player: PlayerController, tick: number) => void;

interface Jumped {
  readonly jump: JumpStrafes;
  readonly hint: ReturnType<typeof hintFor>;
  readonly speed: number;
}

/** Runs ahead with W, jumps, lets the hand do the rest, and lands. */
function jumpWith(hand: Hand, movement: MovementSettings = FREE_MOVEMENT, tickRate: TickRate = 128): Jumped {
  const sandbox = roomSandbox({ ...PLAIN_ROOM, settings: movement });
  sandbox.settings.tickRate = tickRate;
  const trainer = new StrafeTrainer();
  const { player } = sandbox;
  const tick = (): void => {
    trainer.beforeTick(player);
    sandbox.tick(1 / tickRate);
    trainer.afterTick(player);
  };
  player.input.forward = true;
  for (let count = 0; count < tickRate; count++) tick();
  player.input.jump = true;
  tick();
  Object.assign(player.input, { jump: false, forward: false });
  for (let count = 0; !player.onGround; count++) {
    hand(player, count);
    tick();
  }
  const { landed } = trainer;
  if (landed === null) throw new Error('It never landed.');
  return { jump: landed, hint: hintFor(landed, tickRate), speed: player.horizontalSpeed };
}

/** Changes the side so often. */
const EVERY = 20;
function sideAt(tick: number): 'left' | 'right' {
  return Math.floor(tick / EVERY) % 2 === 0 ? 'left' : 'right';
}

describe('the most that a tick can gain', () => {
  it.each([[250, 195], [250, 23.4], [400, 6], [10, 6], [0, 195]])('is what no other view beats, at %d u/s and %d', (speed, acceleration) => {
    let best = 0;
    for (let along = -speed; along <= speed; along += 0.01) {
      const added = Math.max(0, Math.min(acceleration, 30 - along));
      best = Math.max(best, Math.sqrt(speed * speed + 2 * added * along + added * added));
    }
    expect(bestSpeed(speed, acceleration)).toBeGreaterThanOrEqual(best - 1e-9);
    expect(bestSpeed(speed, acceleration)).toBeCloseTo(best, 2);
  });
});

describe.each(TICK_RATES)('strafes at %d ticks', (tickRate) => {
  it.each([['fast air', FREE_MOVEMENT], ['stock air', STOCK_MOVEMENT]])('finds nothing wrong with a perfect jump in %s', (_, movement) => {
    const { jump, hint, speed } = jumpWith((player, tick) => strafeTo(sideAt(tick), player), movement, tickRate);
    expect(jump.strafes.map(({ side }) => side)).toEqual(Array.from({ length: Math.ceil(jump.ticks / EVERY) }, (__, index) => sideAt(index * EVERY)));
    expect(syncOf(jump)).toBe(1);
    // With stamina the hand here is a hair off, as that changes within the tick.
    expect(shareOf(jump)).toBeGreaterThan(0.985);
    expect(jump.lost).toBe(0);
    expect(jump.takeoff + jump.gained).toBeCloseTo(speed, 6);
    expect(hint).toBeNull();
  });

  it('knows A with a turn to the right, and D with one to the left', () => {
    const wrong = jumpWith((player) => {
      player.input.left = true;
      player.yaw -= 128 / tickRate;
    }, FREE_MOVEMENT, tickRate);
    expect(wrong.hint).toBe('wrong-left');
    expect(wrong.jump.strafes).toHaveLength(1);
    expect(syncOf(wrong.jump)).toBeLessThan(0.1);
    const other = jumpWith((player) => {
      player.input.right = true;
      player.yaw += 128 / tickRate;
    }, FREE_MOVEMENT, tickRate);
    expect(other.hint).toBe('wrong-right');
  });

  it('knows W that is held in a strafe which is good without it', () => {
    const { jump, hint } = jumpWith((player, tick) => {
      strafeTo(sideAt(tick), player);
      player.input.forward = true;
    }, FREE_MOVEMENT, tickRate);
    expect(hint).toBe('forward');
    expect(shareOf(jump)).toBeLessThan(0.3);
  });

  it('counts no strafe for a jump with W alone', () => {
    const { jump, hint } = jumpWith((player) => {
      player.input.forward = true;
    }, FREE_MOVEMENT, tickRate);
    expect(jump).toMatchObject({ strafes: [], gainTicks: 0, gained: 0, lost: 0 });
    expect(hint).toBe('none');
    // An arc of a standing jump, with the tick that lands and without the one that jumps.
    expect(jump.ticks / tickRate).toBeCloseTo(0.75, 1);
  });

  it('knows a view that runs ahead, and one that lags behind', () => {
    expect(jumpWith((player, tick) => strafeTo(sideAt(tick), player, 12), FREE_MOVEMENT, tickRate).hint).toBe('fast');
    expect(jumpWith((player, tick) => strafeTo(sideAt(tick), player, -12), FREE_MOVEMENT, tickRate).hint).toBe('slow');
  });

  it('knows both keys at once', () => {
    const { jump, hint } = jumpWith((player, tick) => {
      strafeTo('left', player);
      player.input.right = tick > 10;
    }, FREE_MOVEMENT, tickRate);
    expect(hint).toBe('both');
    // They belong to the strafe that they hold up. It began with the first turn, in the second tick.
    expect(jump.strafes).toMatchObject([{ side: 'left', ticks: jump.ticks - 1 }]);
  });
});

describe('what counts as a jump', () => {
  it('has the speed before a hop and after it', () => {
    const sandbox = roomSandbox({ ...PLAIN_ROOM, settings: STOCK_MOVEMENT });
    const trainer = new StrafeTrainer();
    const { player } = sandbox;
    const pres: (readonly [boolean, number, number])[] = [];
    player.velocity.z = -400;
    for (let tick = 0; tick < 300 && pres.length < 2; tick++) {
      player.input.jump = player.onGround && !player.oldJump;
      const { landings } = sandbox.jumps.state;
      trainer.beforeTick(player);
      sandbox.tick(1 / sandbox.settings.tickRate);
      trainer.afterTick(player);
      if (sandbox.jumps.state.landings > landings && trainer.landed !== null) pres.push([trainer.landed.isHop, trainer.landed.pre, trainer.landed.takeoff]);
    }
    const [first, second] = pres;
    expect(first?.[0]).toBe(false);
    expect(second?.[0]).toBe(true);
    // The clamp of the settings takes the rest.
    expect(first?.[1]).toBeGreaterThan(300);
    expect(first?.[2]).toBeLessThan(290);
    expect(second?.[1]).toBeGreaterThan(200);
  });

  it('measures nothing on a ramp, and forgets a jump that was cut off', () => {
    const sandbox = roomSandbox(SURF_ROOM);
    const trainer = new StrafeTrainer();
    const { player } = sandbox;
    const [x, y, z] = SURF.stages[0]?.ramps[0]?.ridge[0] ?? [0, 0, 0];
    Object.assign(player.origin, { x: x + 40, y: y + 100, z: z - 100 });
    let surfed = 0;
    for (let tick = 0; tick < 300; tick++) {
      player.input.left = true;
      trainer.beforeTick(player);
      sandbox.tick(1 / sandbox.settings.tickRate);
      trainer.afterTick(player);
      if (trainer.unmeasured === 'surf') surfed++;
      expect(trainer.jump).toBeNull();
    }
    expect(surfed).toBeGreaterThan(20);
    expect(trainer.landed).toBeNull();
  });

  it('forgets a jump when the player is put somewhere', () => {
    const sandbox = roomSandbox(PLAIN_ROOM);
    const trainer = new StrafeTrainer();
    const { player } = sandbox;
    const tick = (): void => {
      trainer.beforeTick(player);
      sandbox.tick(1 / 128);
      trainer.afterTick(player);
    };
    for (let count = 0; count < 20; count++) tick();
    player.input.jump = true;
    for (let count = 0; count < 20; count++) tick();
    expect(trainer.jump?.ticks).toBe(19);
    sandbox.reset('player');
    trainer.place();
    player.input.jump = false;
    for (let count = 0; count < 60; count++) tick();
    expect(trainer.jump).toBeNull();
    expect(trainer.landed).toBeNull();
  });
});

describe('watching', () => {
  it.each([...FIXTURE_RUNS.keys()])('changes nothing in the run through %s, and never finds more speed than was possible', async (id) => {
    const room = layMap(mustRead(FIXTURE_TEXTS.get(id) ?? ''));
    const replay = await decodeReplay(FIXTURE_RUNS.get(id) ?? '');
    const player = new ReplayPlayer(room, replay);
    const trainer = new StrafeTrainer();
    const checksum = new RunChecksum();
    const { sandbox } = player;
    while (!player.isOver) {
      trainer.beforeTick(sandbox.player);
      player.step();
      trainer.afterTick(sandbox.player);
      checksum.add(sandbox.player);
      const { jump } = trainer;
      if (jump !== null) expect(jump.net).toBeLessThanOrEqual(jump.possible + 1e-6);
    }
    expect(checksum.text()).toBe(playReplay(room, replay, { hash: mapHash(room) }).checksum);
  });
});
