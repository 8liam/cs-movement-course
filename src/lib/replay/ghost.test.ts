import { describe, expect, it } from 'vitest';
import { buildRoom } from '../map/map';
import { REPLAY_ROOM } from '../testing/replay-course';
import { Ghost } from './ghost';
import { ReplayPlayer } from './replay-player';
import type { Replay } from './replay.types';

const TICKS = 600;
const RATE = 64;
/** Stands for a while, then runs out of the start and into the pit, again and again. */
const REPLAY: Replay = {
  header: { version: 1, map: 'x', hash: 'a'.repeat(64), physics: '0.7.0', tickRate: RATE, unit: 0.03, ticks: TICKS },
  keys: Uint16Array.from({ length: TICKS }, (_, tick) => (tick < 100 ? 0 : 1)),
  yaw: new Int32Array(TICKS),
  pitch: new Int32Array(TICKS),
};

describe('Ghost', () => {
  it('is where its player was at the same time on the clock, also after a new try', () => {
    const room = buildRoom(REPLAY_ROOM);
    const truth = new ReplayPlayer(room, REPLAY);
    while (truth.sandbox.run.phase !== 'running') truth.step();
    const lead = truth.ticks - 1;
    const path = [truth.sandbox.player.origin.z];
    for (let tick = 0; tick < 100; tick++) {
      truth.step();
      path.push(truth.sandbox.player.origin.z);
    }
    const ghost = new Ghost(room, REPLAY, lead);
    for (let run = 0; run < 2; run++) {
      expect(ghost.follow(0)).toBe(true);
      for (let tick = 1; tick < 100; tick++) {
        expect(ghost.follow(tick / RATE)).toBe(true);
        expect(ghost.spot.z).toBe(path[tick - 1]);
      }
      // Half a tick further is halfway to the next place.
      ghost.follow(99.5 / RATE);
      expect(ghost.spot.z).toBeCloseTo(((path[98] ?? 0) + (path[99] ?? 0)) / 2, 9);
    }
  });

  it('stays at its end when the player takes longer', () => {
    const ghost = new Ghost(buildRoom(REPLAY_ROOM), REPLAY, 100);
    expect(ghost.follow(1000)).toBe(true);
    const { z } = ghost.spot;
    expect(ghost.follow(2000)).toBe(true);
    expect(ghost.spot.z).toBe(z);
  });
});
