import { describe, expect, it } from 'vitest';
import { SURF_PRESPEED } from '../room/room.config';
import { SURF, SURF_ROOM } from '../testing/fixtures';
import { roomSandbox, tickUntil } from '../testing/room-sandbox';
import { TEST_DT } from '../testing/testing.config';
import type { Sandbox } from './sandbox';
import type { SandboxEvents } from './sandbox.types';

const STAGES = SURF.stages;
const LOW = -50_000;
const LAST = STAGES.length - 1;
const FAST = 1500;
/** The stage that ends in one. */
const GATE = 2;

function place(sandbox: Sandbox, x: number, y: number, z: number): void {
  Object.assign(sandbox.player.origin, { x, y, z });
  Object.assign(sandbox.player.velocity, { x: 0, y: 0, z: 0 });
  sandbox.tick(TEST_DT);
}

function placeOnPad(sandbox: Sandbox, index: number): void {
  const trigger = STAGES[index]?.trigger;
  if (trigger === undefined) throw new Error(`No pad ${index}.`);
  const { min, max } = trigger;
  place(sandbox, (min[0] + max[0]) / 2, min[1] + 1, (min[2] + max[2]) / 2);
}

/** In a run, over the first ramp. */
function running(events: SandboxEvents = {}): Sandbox {
  const sandbox = roomSandbox(SURF_ROOM, events);
  sandbox.tick(TEST_DT);
  const [x, y, z] = STAGES[0]?.ramps[0]?.ridge[0] ?? [0, 0, 0];
  place(sandbox, x, y + 200, z - 100);
  expect(sandbox.run.phase).toBe('running');
  return sandbox;
}

function fallDown(sandbox: Sandbox): void {
  const { x, z } = sandbox.player.origin;
  place(sandbox, x, LOW, z);
}

function heightOf(index: number): number {
  return STAGES[index]?.pad.max[1] ?? 0;
}

describe('a map with stages', () => {
  it('sends a fall back to the last pad with the clock on', () => {
    const reached: number[] = [];
    const sandbox = running({ onStage: (stage) => reached.push(stage) });
    placeOnPad(sandbox, 0);
    expect(reached).toEqual([1]);
    const { ticks } = sandbox.run;
    fallDown(sandbox);
    expect(sandbox.player.origin.y).toBeCloseTo(heightOf(0), -1);
    expect(sandbox.run).toMatchObject({ phase: 'running', stage: 1, falls: 1 });
    // The tick of the fall is on the clock like every other.
    expect(sandbox.run.ticks).toBe(ticks + 1);
  });

  it('starts over after a fall in the first stage', () => {
    const sandbox = running();
    fallDown(sandbox);
    sandbox.tick(TEST_DT);
    expect(sandbox.run).toMatchObject({ phase: 'armed', ticks: 0, stage: 0, falls: 0 });
  });

  it('counts a pad that someone flies over, and leaves the speed alone', () => {
    const sandbox = running();
    const { pad } = STAGES[0] ?? {};
    if (pad === undefined) throw new Error('No pad.');
    // In front of it and high up, on the way over.
    place(sandbox, (pad.min[0] + pad.max[0]) / 2, pad.max[1] + 500, pad.max[2] + 100);
    expect(sandbox.run.stage).toBe(0);
    sandbox.player.velocity.z = -FAST;
    expect(tickUntil(sandbox, 1, ({ player }) => player.origin.z < pad.min[2])).not.toBeNull();
    expect(sandbox.player.onGround).toBe(false);
    expect(sandbox.run).toMatchObject({ phase: 'running', stage: 1, falls: 0 });
    expect(sandbox.player.horizontalSpeed).toBeCloseTo(FAST, 0);
  });

  it('does not let anyone skip the trigger of a stage', () => {
    const sandbox = running();
    placeOnPad(sandbox, 0);
    placeOnPad(sandbox, 2);
    expect(sandbox.run).toMatchObject({ stage: 1, falls: 1 });
    expect(sandbox.player.origin.y).toBeCloseTo(heightOf(0), -1);
  });

  it('finishes after every stage, and counts the falls', () => {
    const scores: Parameters<NonNullable<SandboxEvents['onScore']>>[0][] = [];
    const sandbox = running({ onScore: (event) => scores.push(event) });
    for (let index = 0; index < LAST; index++) placeOnPad(sandbox, index);
    fallDown(sandbox);
    placeOnPad(sandbox, LAST);
    expect(sandbox.run.phase).toBe('finished');
    expect(scores).toMatchObject([{ roomId: 'surf-line', falls: 1 }]);
  });

  it('takes whoever flies through a gate to the next stage, no faster than out of the start', () => {
    const sandbox = running();
    const { player, run } = sandbox;
    const gate = sandbox.room.stages[GATE];
    if (gate?.isWarp !== true) throw new Error('No gate.');
    for (let index = 0; index < GATE; index++) placeOnPad(sandbox, index);
    const { min, max } = gate.zone;
    const middle = { x: (min[0] + max[0]) / 2, y: (min[1] + max[1]) / 2 };
    place(sandbox, middle.x, middle.y, max[2] + 200);
    expect(run).toMatchObject({ phase: 'running', stage: GATE });
    Object.assign(player.velocity, { x: 0, y: 0, z: -FAST });
    player.yaw = 90;
    expect(tickUntil(sandbox, 1, () => run.stage === GATE + 1)).not.toBeNull();
    expect(player.origin.x).toBe(gate.spawn.at[0]);
    expect(player.origin.z).toBe(gate.spawn.at[2]);
    expect(player.yaw).toBe(gate.spawn.yaw);
    expect(player.horizontalSpeed).toBeCloseTo(SURF_PRESPEED);
    expect(run.falls).toBe(0);
  });
});
