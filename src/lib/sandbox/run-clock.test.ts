import { describe, expect, it } from 'vitest';
import type { Point } from '../geometry/geometry.types';
import type { RoomDefinition } from '../room/room.types';
import { PLAIN_ROOM } from '../testing/fixtures';
import { roomSandbox } from '../testing/room-sandbox';
import { TEST_DT } from '../testing/testing.config';
import type { Sandbox } from './sandbox';
import type { SandboxEvents } from './sandbox.types';

const HIGH = 200;
/** The start ends here, along -Z. A hull reaches 16 further. */
const EDGE = -100;
const FAST = 2000;

/** A slab across the floor. */
function across(from: number, to: number): { min: Point; max: Point } {
  return { min: [-500, 0, from], max: [500, HIGH, to] };
}

/** Start, a thin stage right behind it, a gate, a reset zone and the finish, one after the other along -Z. */
const LINE: RoomDefinition = {
  ...PLAIN_ROOM,
  id: 'line',
  score: 'time',
  checkpoints: true,
  build: (builder) => {
    PLAIN_ROOM.build(builder);
    builder.zone('start', [-500, 0, EDGE], [500, HIGH, 100]);
    builder.stage({ zone: across(-124, -112), spawn: { at: [0, 0, -200], yaw: 0 }, lowest: -100 });
    builder.stage({ zone: across(-420, -400), spawn: { at: [0, 0, -600], yaw: 0 }, lowest: -100, isWarp: true });
    builder.zone('reset', [-500, 0, -820], [500, HIGH, -800]);
    builder.zone('finish', [-500, 0, -1020], [500, HIGH, -1000]);
  },
};

function put(sandbox: Sandbox, z: number, speed = 0): void {
  Object.assign(sandbox.player.origin, { x: 0, y: 0.1, z });
  Object.assign(sandbox.player.velocity, { x: 0, y: 0, z: -speed });
  sandbox.tick(TEST_DT);
}

/** In the start, one fast tick away from being out of it. */
function atTheEdge(definition: RoomDefinition, events: SandboxEvents = {}): Sandbox {
  const sandbox = roomSandbox(definition, events);
  put(sandbox, EDGE - 10);
  expect(sandbox.run).toMatchObject({ phase: 'armed', ticks: 0 });
  return sandbox;
}

describe('the clock of a run', () => {
  it('counts every tick once, through a stage, a gate, a reset zone and a teleport', () => {
    const splits: number[] = [];
    const scores: number[] = [];
    const sandbox = atTheEdge(LINE, {
      onStage: (_, seconds) => splits.push(seconds / TEST_DT),
      onScore: ({ value }) => scores.push(value / TEST_DT),
    });
    const { run } = sandbox;
    put(sandbox, EDGE - 10, FAST);
    expect(run).toMatchObject({ phase: 'running', ticks: 1, stage: 1 });
    put(sandbox, -300);
    expect(sandbox.setCheckpoint()).toBe(true);
    expect(run.ticks).toBe(2);
    put(sandbox, -410);
    expect(run).toMatchObject({ ticks: 3, stage: 2 });
    put(sandbox, -810);
    expect(run).toMatchObject({ ticks: 4, falls: 1 });
    sandbox.teleport();
    sandbox.tick(TEST_DT);
    expect(run).toMatchObject({ ticks: 5, teleports: 1 });
    put(sandbox, -1010);
    expect(run).toMatchObject({ phase: 'finished', ticks: 6, splits: [1, 3] });
    expect({ splits, scores }).toEqual({ splits: [1, 3], scores: [6] });
  });

  it('counts a finish that is touched in the tick that leaves the start', () => {
    const scores: number[] = [];
    const definition: RoomDefinition = {
      ...PLAIN_ROOM,
      score: 'time',
      build: (builder) => {
        PLAIN_ROOM.build(builder);
        builder.zone('start', [-500, 0, EDGE], [500, HIGH, 100]);
        builder.zone('finish', [-500, 0, -124], [500, HIGH, -112]);
      },
    };
    const sandbox = atTheEdge(definition, { onScore: ({ value }) => scores.push(value / TEST_DT) });
    put(sandbox, EDGE - 10, FAST);
    expect(sandbox.run).toMatchObject({ phase: 'finished', ticks: 1 });
    expect(scores).toEqual([1]);
  });

  it('gives back all of a run that waited while its player stood in the start', () => {
    const sandbox = atTheEdge(LINE);
    const { run } = sandbox;
    put(sandbox, EDGE - 10, FAST);
    put(sandbox, -410);
    put(sandbox, -810);
    put(sandbox, -900);
    sandbox.setCheckpoint();
    const { ticks } = run;
    expect(run).toMatchObject({ stage: 2, falls: 1, splits: [1, 2] });
    for (let tick = 0; tick < 3; tick++) put(sandbox, 0);
    expect(run).toEqual({ phase: 'armed', ticks: 0, teleports: 0, stage: 0, falls: 0, splits: [] });
    sandbox.teleport();
    sandbox.tick(TEST_DT);
    expect(run).toEqual({ phase: 'running', ticks: ticks + 4, teleports: 1, stage: 2, falls: 1, splits: [1, 2] });
    put(sandbox, -1010);
    expect(run.phase).toBe('finished');
  });

  it('stays as it is after the finish, until the player is on the spawn again', () => {
    const scores: number[] = [];
    const sandbox = atTheEdge(LINE, { onScore: ({ value }) => scores.push(value) });
    const { run } = sandbox;
    const play = (): void => {
      put(sandbox, EDGE - 10, FAST);
      put(sandbox, -410);
      put(sandbox, -900);
      sandbox.setCheckpoint();
      put(sandbox, -1010);
    };
    play();
    const over = { phase: 'finished', ticks: 4, teleports: 0, stage: 2, falls: 0, splits: [1, 2] };
    expect(run).toEqual(over);
    expect(sandbox.needsRespawn).toBe(false);
    expect(sandbox.teleport()).toBe(true);
    put(sandbox, -1010);
    put(sandbox, EDGE - 10);
    expect(sandbox.needsRespawn).toBe(true);
    play();
    expect(run).toEqual(over);
    expect(scores).toHaveLength(1);
    sandbox.reset('player');
    put(sandbox, EDGE - 10);
    expect(run).toMatchObject({ phase: 'armed', ticks: 0 });
    play();
    expect(scores).toHaveLength(2);
  });

  it('is over with a teleport into the start, even when that very tick leaves it again', () => {
    const sandbox = atTheEdge(LINE);
    const { run } = sandbox;
    put(sandbox, EDGE - 15);
    expect(sandbox.setCheckpoint()).toBe(true);
    put(sandbox, EDGE - 10, FAST);
    put(sandbox, -410);
    expect(run.stage).toBe(2);
    sandbox.teleport();
    sandbox.player.velocity.z = -FAST;
    sandbox.tick(TEST_DT);
    expect(run).toMatchObject({ phase: 'running', ticks: 1, stage: 1, teleports: 0 });
  });
});

describe('a map without checkpoints', () => {
  it('sets none and goes back to none, whoever asks', () => {
    const sandbox = atTheEdge({ ...LINE, checkpoints: false });
    for (let tick = 0; tick < 8; tick++) sandbox.tick(TEST_DT);
    expect(sandbox.player.onGround).toBe(true);
    expect(sandbox.setCheckpoint()).toBe(false);
    expect(sandbox.hasCheckpoint).toBe(false);
    const { z } = sandbox.player.origin;
    expect(sandbox.teleport()).toBe(false);
    expect(sandbox.player.origin.z).toBe(z);
    expect(sandbox.run.teleports).toBe(0);
  });
});

describe('a map with a start and no finish', () => {
  const OPEN: RoomDefinition = {
    ...PLAIN_ROOM,
    id: 'open',
    build: (builder) => {
      PLAIN_ROOM.build(builder);
      builder.zone('start', [-500, 0, EDGE], [500, HIGH, 100]);
    },
  };

  it('never arms or starts the clock', () => {
    const sandbox = roomSandbox(OPEN);
    put(sandbox, EDGE - 10);
    expect(sandbox.run.phase).toBe('idle');
    put(sandbox, EDGE - 10, FAST);
    put(sandbox, -400);
    expect(sandbox.run).toMatchObject({ phase: 'idle', ticks: 0 });
  });
});
