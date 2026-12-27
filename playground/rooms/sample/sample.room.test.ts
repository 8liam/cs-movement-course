import { describe, expect, it } from 'vitest';
import type { Sandbox } from '../../../src/index';
import { TICK_RATES } from '../../../src/lib/storage/storage.config';
import { roomSandbox, tickUntil } from '../../../src/lib/testing/room-sandbox';
import { describeRoom } from '../../../src/lib/testing/room-suite';
import { DECK, HOP_LEDGES, Z } from './sample.layout';
import { SAMPLE_ROOM } from './sample.room';

describeRoom(SAMPLE_ROOM);

const DEGREES = 180 / Math.PI;
/** Jumps this close to an edge. */
const EDGE = 24;

/** Looks at a spot and runs there. */
function runTo({ player }: Sandbox, x: number, z: number): void {
  player.yaw = Math.atan2(player.origin.x - x, player.origin.z - z) * DEGREES;
  player.input.forward = true;
}

/** The keys for where the player is now. */
function steer(sandbox: Sandbox): void {
  const { player } = sandbox;
  const { origin, input } = player;
  Object.assign(input, { forward: false, left: false, jump: false });
  if (origin.z > Z.deckNear) {
    const next = HOP_LEDGES.find(({ z }) => origin.z > z[1]) ?? DECK;
    runTo(sandbox, (next.x[0] + next.x[1]) / 2, (next.z[0] + next.z[1]) / 2);
    const under = HOP_LEDGES.find(({ z }) => origin.z <= z[1] + 16 && origin.z >= z[0] - 16);
    const edge = under?.z[0] ?? -320;
    input.jump = player.onGround && origin.z < edge + EDGE;
    return;
  }
  if (origin.z > Z.towerNear) {
    runTo(sandbox, 0, Z.towerNear - 100);
    player.pitch = player.onLadder ? 60 : 0;
    return;
  }
  player.pitch = 0;
  if (player.onGround && origin.z > Z.towerFar) {
    runTo(sandbox, 40, Z.towerFar - 200);
    return;
  }
  // Into the ramp, which rises to the left.
  player.yaw = 0;
  input.left = true;
}

describe.each(TICK_RATES)('sample at %i ticks', (rate) => {
  it('can be played to the end', () => {
    const sandbox = roomSandbox(SAMPLE_ROOM);
    const seen = { water: false, ladder: false, surf: false };
    const time = tickUntil(
      sandbox,
      40,
      ({ player, run }) => {
        seen.water ||= player.waterLevel >= 2;
        seen.ladder ||= player.onLadder;
        seen.surf ||= player.surfing;
        steer(sandbox);
        return run.phase === 'finished';
      },
      1 / rate,
    );
    expect(seen).toEqual({ water: true, ladder: true, surf: true });
    expect(time).not.toBeNull();
  });
});
