import { describe, expect, it } from 'vitest';
import type { MapFile, MapPart } from '../map-file/map-file.types';
import { TICK_RATES } from '../room/room.config';
import { perSecond } from '../room/tick-rate';
import type { TickRate } from '../room/room.types';
import { Sandbox } from '../sandbox/sandbox';
import type { SandboxEvents } from '../sandbox/sandbox.types';
import { booster, moverRoom, platform } from '../testing/mover-rooms';
import { roomSandbox } from '../testing/room-sandbox';
import { progressAt } from './platform-way';

/** Feet rest this far above a floor, or a little less. */
const GAP = 0.04;
const WALL: MapPart = { id: 'wall', type: 'block', min: [300, 0, -400], max: [316, 400, 400] };

function sandboxOf(rate: TickRate, parts: readonly MapPart[], more: Partial<Omit<MapFile, 'parts'>> = {}, events: SandboxEvents = {}): Sandbox {
  const sandbox = roomSandbox(moverRoom(parts, { tickRate: rate, ...more }), events);
  sandbox.settings.tickRate = perSecond(rate);
  return sandbox;
}

function put({ player }: Sandbox, x: number, y: number, z: number): void {
  Object.assign(player.origin, { x, y, z });
  Object.assign(player.velocity, { x: 0, y: 0, z: 0 });
}

function run(sandbox: Sandbox, seconds: number, each: () => void = () => undefined): void {
  const { tickRate } = sandbox.settings;
  for (let tick = 0; tick < seconds * tickRate; tick++) {
    sandbox.tick(1 / tickRate);
    each();
  }
}

describe('the way of a platform', () => {
  const way = { travel: [0, 0, 0], seconds: 2, wait: 1, offset: 0 } as const;

  it.each(TICK_RATES)('waits, goes, waits and comes back, at %i ticks', (rate) => {
    expect([0, 1, 2, 3, 3.5, 4, 5, 6, 7, 8].map((seconds) => progressAt(way, seconds * rate, rate))).toEqual([0, 0, 0.5, 1, 1, 1, 0.5, 0, 0, 0.5]);
    for (const offset of [2, 14]) expect(progressAt({ ...way, offset }, 0, rate)).toBe(0.5);
  });

  it('goes straight on between two ticks', () => {
    const short = { ...way, seconds: 0.3, wait: 0 };
    for (let tick = 0; tick < 100; tick++) {
      const [before, between, after] = [0, 0.5, 1].map((more) => progressAt(short, tick + more, 64));
      expect(between).toBeCloseTo(((before ?? NaN) + (after ?? NaN)) / 2, 12);
    }
  });
});

describe.each(TICK_RATES)('a platform at %i ticks', (rate) => {
  const real = perSecond(rate);
  /** A way takes whole ticks, and at 66 a second is not a whole number of them. */
  const speedOf = (units: number, seconds: number): number => (units * real) / Math.round(seconds * real);
  /** On top of it, after a moment to land. */
  function riding(plan: Parameters<typeof platform>[0], parts: readonly MapPart[] = []): Sandbox {
    const sandbox = sandboxOf(rate, [platform({ wait: 1, ...plan }), ...parts]);
    put(sandbox, 0, 17, -136);
    run(sandbox, 0.5);
    expect(sandbox.player.onGround).toBe(true);
    return sandbox;
  }

  it.each([
    ['up and down', [0, 256, 0]],
    ['sideways', [256, 0, 0]],
    ['slantwise', [200, 150, -100]],
  ] as const)('carries whoever stands on it %s, without a hop', (_name, travel) => {
    const sandbox = riding({ travel });
    let [highest, farthest] = [0, 0];
    run(sandbox, 10, () => {
      const { player } = sandbox;
      const progress = progressAt({ ...platform({ travel }), wait: 1, offset: 0 }, sandbox.ticksSinceSpawn, real);
      expect(player.onGround).toBe(true);
      expect(player.horizontalSpeed).toBe(0);
      expect(player.origin.x).toBeCloseTo(travel[0] * progress, 6);
      expect(player.origin.y - 16 - travel[1] * progress).toBeGreaterThan(0);
      expect(player.origin.y - 16 - travel[1] * progress).toBeLessThan(GAP);
      highest = Math.max(highest, player.origin.y);
      farthest = Math.max(farthest, player.origin.x);
    });
    expect(highest).toBeCloseTo(16 + travel[1], 0);
    expect(farthest).toBeCloseTo(travel[0], 6);
  });

  it('gives its speed to a jump, and takes it back on a landing', () => {
    const sandbox = riding({ travel: [512, 0, 0], seconds: 2 });
    run(sandbox, 1);
    const { player } = sandbox;
    const from = player.origin.x;
    player.input.jump = true;
    sandbox.tick(1 / real);
    player.input.jump = false;
    expect(player.onGround).toBe(false);
    expect(player.velocity.x).toBeCloseTo(speedOf(512, 2), 6);
    while (!player.onGround) sandbox.tick(1 / real);
    expect(player.horizontalSpeed).toBeCloseTo(0, 6);
    // Straight up on it is straight down on it.
    expect(player.origin.x).toBeCloseTo(progressAt({ ...platform(), wait: 1, offset: 0 }, sandbox.ticksSinceSpawn, real) * 512, 6);
    expect(player.origin.x).toBeGreaterThan(from + 100);
  });

  /** How high a jump goes from a platform on its way. */
  const heightOf = (travel: readonly [number, number, number]): number => {
    const sandbox = riding({ travel, seconds: 2 });
    run(sandbox, 1);
    const { player } = sandbox;
    const from = player.origin.y;
    player.input.jump = true;
    sandbox.tick(1 / real);
    player.input.jump = false;
    let top = 0;
    while (player.velocity.y > 0) {
      sandbox.tick(1 / real);
      top = player.origin.y - from;
    }
    return top;
  };

  it('throws higher from a lift that goes up', () => {
    expect(heightOf([0, 200, 0])).toBeGreaterThan(heightOf([200, 0, 0]) + 30);
  });

  it('keeps the speed of the platform for whoever walks off it', () => {
    const sandbox = sandboxOf(rate, [platform({ min: [-64, 200, -200], max: [64, 216, -72], travel: [0, 0, -1024], seconds: 4 })]);
    const { player } = sandbox;
    put(sandbox, 0, 217, -136);
    run(sandbox, 1);
    player.input.right = true;
    while (player.onGround) sandbox.tick(1 / real);
    expect(player.velocity.z).toBeCloseTo(-speedOf(1024, 4), 6);
    expect(player.velocity.x).toBeGreaterThan(200);
  });

  it('pushes a player aside and gives no speed', () => {
    const sandbox = sandboxOf(rate, [platform({ min: [-64, 0, -200], max: [64, 100, -72], travel: [200, 0, 0], seconds: 1, wait: 0.5 })]);
    put(sandbox, 90, 1, -136);
    run(sandbox, 1.5);
    expect(sandbox.player.origin.x).toBeGreaterThan(64 + 200 + 16);
    expect(sandbox.player.origin.x).toBeLessThan(64 + 200 + 16 + GAP);
    expect(sandbox.player.horizontalSpeed).toBe(0);
    expect(sandbox.player.onGround).toBe(true);
    // It goes back alone.
    const { x } = sandbox.player.origin;
    run(sandbox, 1.5);
    expect(sandbox.player.origin.x).toBe(x);
  });

  it('never goes through a player, however thin and fast it is', () => {
    const sandbox = sandboxOf(rate, [platform({ min: [-64, 0, -200], max: [-63, 100, -72], travel: [340, 0, 0], seconds: 0.1, wait: 0.5 })]);
    put(sandbox, 0, 1, -136);
    run(sandbox, 0.75);
    expect(sandbox.player.origin.x).toBeGreaterThan(-63 + 340 + 16);
  });

  it('pushes a player up a step', () => {
    const step: MapPart = { id: 'step', type: 'block', min: [150, 0, -400], max: [400, 16, 400] };
    const sandbox = sandboxOf(rate, [platform({ min: [-64, 20, -200], max: [64, 100, -72], travel: [150, 0, 0], seconds: 1, wait: 0.5 }), step]);
    put(sandbox, 90, 1, -136);
    run(sandbox, 1.5);
    expect(sandbox.player.origin.x).toBeGreaterThan(64 + 150 + 16);
    expect(sandbox.player.origin.y).toBeCloseTo(16, 1);
  });

  it('lifts a player who stands beside the way up of it, and lands them on it', () => {
    const sandbox = sandboxOf(rate, [platform({ min: [-64, -16, -200], max: [64, 8, -72], travel: [0, 200, 0], seconds: 1, wait: 0.5 })]);
    put(sandbox, 0, 100, -136);
    run(sandbox, 1.5);
    expect(sandbox.player.onGround).toBe(true);
    expect(sandbox.player.origin.y).toBeCloseTo(208, 1);
  });

  it('leaves whoever stands on the floor as well on the floor', () => {
    const sandbox = sandboxOf(rate, [platform({ min: [-64, -16, -200], max: [64, 0, -72], travel: [400, 0, 0], seconds: 2 })]);
    put(sandbox, 0, 1, -136);
    run(sandbox, 2);
    expect(sandbox.player.origin.x).toBe(0);
  });

  it('crushes a player against a wall and under it, which is a fall', () => {
    const resets: string[] = [];
    const onReset = (_room: unknown, reason: string): number => resets.push(reason);
    const aside = sandboxOf(rate, [WALL, platform({ min: [-64, 0, -200], max: [64, 100, -72], travel: [230, 0, 0], seconds: 1, wait: 0.5 })], {}, { onReset });
    put(aside, 270, 1, -136);
    run(aside, 1.5);
    expect(resets).toEqual(['fell']);
    expect(aside.player.origin.x).toBe(0);
    const under = sandboxOf(rate, [platform({ min: [-64, 200, -200], max: [64, 216, -72], travel: [0, -160, 0], seconds: 1, wait: 0.5 })], {}, { onReset });
    put(under, 0, 1, -136);
    run(under, 1.5);
    expect(resets).toEqual(['fell', 'fell']);
  });

  it('spares a player who ducks under it', () => {
    let resets = 0;
    const sandbox = sandboxOf(rate, [platform({ min: [-64, 200, -200], max: [64, 216, -72], travel: [0, -140, 0], seconds: 1, wait: 0.5 })], {}, { onReset: () => resets++ });
    put(sandbox, 0, 1, -136);
    sandbox.player.input.duck = true;
    run(sandbox, 1.5);
    expect(resets).toBe(0);
    // Without room to stand up.
    sandbox.player.input.duck = false;
    run(sandbox, 0.4);
    expect(sandbox.player.ducked).toBe(true);
  });

  it('starts over with the run, and not with a fall in a stage', () => {
    const stage = { id: 'two', type: 'stage', min: [-64, 0, -400], max: [64, 96, -300], spawn: { at: [0, 0, -350], yaw: 0 } } as const;
    const { zones } = moverRoomZones();
    const sandbox = sandboxOf(rate, [platform()], { zones: [...zones, stage], killY: -100 });
    run(sandbox, 0.25);
    put(sandbox, 0, 1, -350);
    run(sandbox, 0.5);
    expect(sandbox.run).toMatchObject({ phase: 'running', stage: 1 });
    const { ticksSinceSpawn } = sandbox;
    put(sandbox, 0, -200, -350);
    sandbox.tick(1 / real);
    expect(sandbox.run).toMatchObject({ phase: 'running', stage: 1, falls: 1 });
    expect(sandbox.ticksSinceSpawn).toBe(ticksSinceSpawn + 1);
    sandbox.reset('player');
    expect(sandbox.ticksSinceSpawn).toBe(0);
  });

  it('counts the tick in which it crushed someone in a stage', () => {
    const stage = { id: 'two', type: 'stage', min: [200, 0, -400], max: [299, 96, 0], spawn: { at: [0, 0, -350], yaw: 0 } } as const;
    const { zones } = moverRoomZones();
    const sandbox = sandboxOf(rate, [WALL, platform({ min: [-64, 0, -200], max: [64, 100, -72], travel: [230, 0, 0], seconds: 1, wait: 0.5 })], { zones: [...zones, stage] });
    run(sandbox, 0.25);
    put(sandbox, 270, 1, -136);
    const before = sandbox.ticksSinceSpawn;
    run(sandbox, 1.25);
    expect(sandbox.run).toMatchObject({ phase: 'running', stage: 1, falls: 1, ticks: Math.ceil(1.25 * real) });
    expect(sandbox.ticksSinceSpawn).toBe(before + Math.ceil(1.25 * real));
    expect(sandbox.player.origin.z).toBeCloseTo(-350, 3);
  });

  it('takes a checkpoint along, and does not go back in time for it', () => {
    const sandbox = sandboxOf(rate, [platform({ travel: [512, 0, 0], wait: 1 })], { checkpoints: true });
    const way = () => progressAt({ ...platform(), wait: 1, offset: 0 }, sandbox.ticksSinceSpawn, real) * 512;
    put(sandbox, 10, 17, -130);
    run(sandbox, 1.5);
    const { player } = sandbox;
    const [x, z] = [player.origin.x, player.origin.z];
    const from = way();
    expect(from).toBeCloseTo(128, -1);
    expect(x).toBeCloseTo(10 + from, 6);
    expect(sandbox.setCheckpoint()).toBe(true);
    put(sandbox, 0, 1, -800);
    run(sandbox, 1);
    expect(sandbox.teleport()).toBe(true);
    expect(way() - from).toBeCloseTo(256, -1);
    expect(player.origin.x).toBeCloseTo(x + way() - from, 6);
    expect(player.origin.z).toBe(z);
    run(sandbox, 0.25);
    expect(player.onGround).toBe(true);
    expect(way() - from).toBeCloseTo(320, -1);
    expect(player.origin.x).toBeCloseTo(x + way() - from, 6);
  });

  it('keeps a player out of a checkpoint that it is in the place of', () => {
    const sandbox = sandboxOf(rate, [platform({ min: [100, 0, -200], max: [228, 100, -72], travel: [-100, 0, 0], seconds: 1, wait: 1 })], { checkpoints: true });
    put(sandbox, 60, 1, -136);
    run(sandbox, 0.5);
    expect(sandbox.setCheckpoint()).toBe(true);
    put(sandbox, 0, 1, -800);
    run(sandbox, 2);
    expect(sandbox.teleport()).toBe(false);
    expect(sandbox.hasCheckpoint).toBe(true);
    expect(sandbox.player.origin.z).toBe(-800);
    run(sandbox, 2);
    expect(sandbox.teleport()).toBe(true);
    expect(sandbox.player.origin.x).toBe(60);
  });

  it('is at another place for another player in the same room, as for a ghost', () => {
    const [first, alone] = [riding({ travel: [256, 64, 0] }), riding({ travel: [256, 64, 0] })];
    run(alone, 1);
    // In the middle of its ticks there are those of the first, who has been here for longer.
    run(first, 0.75);
    const second = new Sandbox(first.map);
    second.settings.tickRate = real;
    put(second, 0, 17, -136);
    run(second, 0.5, () => first.tick(1 / real));
    run(second, 1, () => first.tick(1 / real));
    expect(second.player.origin).toEqual(alone.player.origin);
    expect(first.player.origin.x).toBeGreaterThan(second.player.origin.x + 50);
  });
});

describe.each(TICK_RATES)('a booster at %i ticks', (rate) => {
  const real = perSecond(rate);
  it('gives its speed once, however long someone is in it and however often they come', () => {
    const lane = booster({ min: [-64, 0, -600], max: [64, 32, -72], pitch: 0, speed: 700 });
    const sandbox = sandboxOf(rate, [lane]);
    const { player } = sandbox;
    for (let round = 0; round < 2; round++) {
      put(sandbox, 0, 1, -40);
      player.input.forward = true;
      let fastest = 0;
      run(sandbox, 1, () => (fastest = Math.max(fastest, player.horizontalSpeed)));
      expect(fastest).toBeCloseTo(700, 6);
    }
  });

  it('throws everybody equally high, whatever they fall from', () => {
    const topFrom = (height: number): number => {
      const sandbox = sandboxOf(rate, [booster()]);
      const { player } = sandbox;
      put(sandbox, 0, height, -136);
      let hasBounced = false;
      let top = 0;
      run(sandbox, 3, () => {
        if (player.velocity.y > 0) hasBounced = true;
        if (hasBounced) top = Math.max(top, player.origin.y);
      });
      return top;
    };
    const top = topFrom(1);
    // 600 up against a gravity of 800.
    expect(top).toBeGreaterThan(600 ** 2 / 1600);
    expect(top).toBeLessThan(600 ** 2 / 1600 + 8 + 600 / real);
    expect(Math.abs(topFrom(200) - top)).toBeLessThan(600 / rate + 1);
  });

  it('leaves a faster player alone, and what goes across it', () => {
    const sandbox = sandboxOf(rate, [booster({ pitch: 0, speed: 400, min: [-64, 100, -200], max: [64, 300, -72] })]);
    put(sandbox, 0, 200, -100);
    Object.assign(sandbox.player.velocity, { x: 50, z: -900 });
    sandbox.tick(1 / real);
    expect(sandbox.player.velocity.z).toBeCloseTo(-900, 6);
    put(sandbox, 0, 200, -100);
    Object.assign(sandbox.player.velocity, { x: 50, z: 300 });
    sandbox.tick(1 / real);
    expect(sandbox.player.velocity.z).toBeCloseTo(-400, 6);
    expect(sandbox.player.velocity.x).toBeCloseTo(50, 6);
  });

  it('catches a player who is past it within one tick', () => {
    const sandbox = sandboxOf(rate, [booster({ pitch: 0, speed: 3500, min: [-64, 100, -101], max: [64, 300, -100] })]);
    put(sandbox, 0, 200, -80);
    sandbox.player.velocity.z = -3000;
    put(sandbox, 0, 200, -83);
    sandbox.player.velocity.z = -3000;
    sandbox.tick(1 / real);
    expect(sandbox.player.velocity.z).toBeCloseTo(-3500, 6);
  });

  it('makes a jump over it no jump to measure', () => {
    const sandbox = sandboxOf(rate, [booster({ pitch: 0, speed: 700 })]);
    const { player } = sandbox;
    put(sandbox, 0, 1, -40);
    run(sandbox, 0.1);
    Object.assign(player.input, { forward: true, jump: true });
    sandbox.tick(1 / real);
    player.input.jump = false;
    run(sandbox, 1.5);
    expect(sandbox.jumps.state).toMatchObject({ takeoffs: 1, landings: 0 });
  });
});

function moverRoomZones(): Pick<MapFile, 'zones'> {
  return {
    zones: [
      { id: 'start', type: 'start', min: [-64, 0, -32], max: [64, 96, 64] },
      { id: 'finish', type: 'finish', min: [-2000, 0, -2000], max: [2000, 96, -1900] },
    ],
  };
}
