import type { Sandbox } from '../sandbox/sandbox';
import { FUZZ_HOLD_TICKS, FUZZ_SECONDS, TEST_DT } from './testing.config';

/** Small seeded generator (mulberry32), so a failing walk can be replayed. */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export interface FuzzReport {
  /** Ticks the hull spent inside a solid. */
  embedded: number;
  lowestY: number;
  valid: boolean;
}

/** Mashes keys and swings the view for a while. */
export function mashKeys(sandbox: Sandbox, seed: number): FuzzReport {
  const random = seededRandom(seed);
  const { player } = sandbox;
  const { input } = player;
  const report: FuzzReport = { embedded: 0, lowestY: Infinity, valid: true };
  let turn = 0;
  for (let tick = 0; tick * TEST_DT < FUZZ_SECONDS; tick++) {
    if (tick % FUZZ_HOLD_TICKS === 0) {
      input.forward = random() < 0.75;
      input.back = !input.forward && random() < 0.3;
      input.left = random() < 0.3;
      input.right = !input.left && random() < 0.3;
      input.jump = random() < 0.5;
      input.duck = random() < 0.25;
      input.walk = random() < 0.1;
      turn = (random() - 0.5) * 4;
      player.pitch = (random() - 0.5) * 120;
    }
    player.yaw += turn;
    sandbox.tick(TEST_DT);
    if (!sandbox.room.world.isPositionFree(player.origin, player.mins, player.maxs)) {
      report.embedded++;
    }
    report.lowestY = Math.min(report.lowestY, player.origin.y);
    if (!Number.isFinite(player.origin.x + player.velocity.x + player.origin.y)) {
      report.valid = false;
    }
  }
  return report;
}
