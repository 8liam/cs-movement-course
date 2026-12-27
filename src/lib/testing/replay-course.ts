import { WATER_LEVEL } from '@unsurf/cs-movement';
import { KeyState } from '../input/key-state';
import type { LiveRun } from '../replay/live-run';
import { FREE_MOVEMENT } from '../room/room.config';
import type { RoomDefinition } from '../room/room.types';

const HALF = 128;
const HIGH = 200;
/** Along -Z, where each part begins and ends. */
const Z = {
  start: -200,
  tunnel: [-600, -400],
  stage: [-750, -700],
  pit: [-900, -800],
  checkpoint: -950,
  teleport: -1050,
  pool: [-1500, -1200],
  gate: [-1750, -1700],
  end: -1800,
} as const;
const TOP = 64;
/** A second piece of floor that only the gate leads to. It is run along -X. */
const FAR = { x: [600, 1100], z: [-1128, -872], spawn: 1000, finish: [600, 700] } as const;

/** Duck through a tunnel, fall, jump a pit, teleport, swim, climb and go through a gate. */
export const REPLAY_ROOM: RoomDefinition = {
  id: 'replay-course',
  title: 'Replay course',
  goal: 'Do one of everything.',
  hint: 'For tests.',
  settings: FREE_MOVEMENT,
  score: 'time',
  checkpoints: true,
  bounds: { min: [-400, -400, -2200], max: [1400, 1000, 200] },
  killY: -300,
  lowest: -300,
  mist: { top: -300, bottom: -600 },
  spawn: { at: [0, 0, -60], yaw: 7.3 },
  build: (builder) => {
    builder.box([-HALF, -16, Z.pit[1]], [HALF, 0, 0], 'floor');
    builder.box([-HALF, 56, Z.tunnel[0]], [HALF, HIGH, Z.tunnel[1]], 'block');
    builder.box([-HALF, -16, Z.pool[1]], [HALF, 0, Z.pit[0]], 'floor');
    builder.box([-HALF, -144, Z.pool[0]], [HALF, -128, Z.pool[1]], 'floor');
    builder.box([-HALF, -144, Z.pool[1]], [HALF, -16, Z.pool[1] + 16], 'floor');
    for (const side of [-1, 1]) {
      builder.box([Math.min(side * HALF, side * (HALF + 16)), -144, Z.end], [Math.max(side * HALF, side * (HALF + 16)), HIGH, Z.pool[1]], 'wall');
    }
    builder.water([-HALF, -128, Z.pool[0]], [HALF, -16, Z.pool[1]]);
    builder.box([-HALF, -144, Z.end], [HALF, TOP, Z.pool[0]], 'wall');
    builder.ladder([-32, -96, Z.pool[0]], [32, TOP, Z.pool[0] + 8]);
    builder.box([FAR.x[0], -16, FAR.z[0]], [FAR.x[1], 0, FAR.z[1]], 'floor');
    builder.zone('start', [-HALF, 0, Z.start], [HALF, HIGH, 0]);
    builder.zone('finish', [FAR.finish[0], 0, FAR.z[0]], [FAR.finish[1], HIGH, FAR.z[1]]);
    builder.stage({
      zone: { min: [-HALF, 0, Z.stage[0]], max: [HALF, HIGH, Z.stage[1]] },
      spawn: { at: [0, 0, Z.stage[1] - 20], yaw: -3.7, pitch: -2 },
      lowest: -200,
    });
    builder.stage({
      zone: { min: [-HALF, TOP, Z.gate[0]], max: [HALF, TOP + HIGH, Z.gate[1]] },
      spawn: { at: [FAR.spawn, 0, -1000], yaw: 90 },
      lowest: -200,
      isWarp: true,
    });
  },
};

export interface Seen {
  water: boolean;
  ladder: boolean;
  ducked: boolean;
  surf: boolean;
  teleports: number;
  falls: number;
  stages: number;
}

/**
 * Hands for that room: real keys, the wheel, and a mouse that reports parts of
 * counts and trembles. They only ever see the player, and touch nothing in it.
 */
export class CourseHands {
  readonly keys = new KeyState();
  readonly seen: Seen = { water: false, ladder: false, ducked: false, surf: false, teleports: 0, falls: 0, stages: 0 };
  private readonly random: () => number;
  private readonly run: LiveRun;
  private readonly unit: number;
  private hasTeleported = false;
  private hasCheckpoint = false;
  private time = 0;

  constructor(run: LiveRun, unit: number, random: () => number) {
    this.run = run;
    this.unit = unit;
    this.random = random;
  }

  /** Moves the mouse and the keys for the next tick. */
  act(): void {
    const { player, run } = this.run.sandbox;
    const { origin } = player;
    const { z } = origin;
    this.time++;
    const isFar = origin.x > FAR.x[0] - 100;
    const hasFallen = run.falls > 0;
    this.hold('KeyW', true);
    this.hold('KeyC', z > Z.tunnel[0] - 24 && z < Z.tunnel[1] + 40 && !isFar);
    this.hold('ShiftLeft', z < -300 && z > -340);
    const isAtPit = z < Z.pit[1] + 30 && z > Z.pit[1] - 10;
    const wantsHop = isAtPit ? hasFallen : isFar || (z < -220 && z > -340);
    // One notch now and then, as a finger on the wheel does.
    if (wantsHop && this.time % 2 === 0 && player.onGround) this.keys.scroll();
    if (hasFallen && z < Z.checkpoint && z > Z.checkpoint - 60 && player.onGround && !this.hasCheckpoint) {
      this.hasCheckpoint = true;
      this.run.setCheckpoint();
    }
    if (z < Z.teleport && this.hasCheckpoint && !this.hasTeleported) {
      this.hasTeleported = true;
      this.run.teleport();
    }
    this.look(isFar ? 90 : (Math.atan2(origin.x, 400) * 180) / Math.PI, player.onLadder || player.waterLevel >= WATER_LEVEL.Waist ? 30 : 0);
    this.notice();
  }

  private notice(): void {
    const { seen, run: { sandbox: { player, run } } } = this;
    seen.water ||= player.waterLevel >= WATER_LEVEL.Waist;
    seen.ladder ||= player.onLadder;
    seen.ducked ||= player.ducked;
    seen.surf ||= player.surfing;
    seen.teleports = run.teleports;
    seen.falls = run.falls;
    seen.stages = run.stage;
  }

  private hold(code: string, isDown: boolean): void {
    if (isDown) this.keys.press(code);
    else this.keys.release(code);
  }

  /** Turns part of the way there, in counts with fractions, and shakes. */
  private look(yaw: number, pitch: number): void {
    const { player } = this.run.sandbox;
    const counts = (from: number, to: number): number => ((from - to) / this.unit) * 0.1 + (this.random() - 0.5) * 9;
    this.run.turn(-counts(player.yaw, yaw), -counts(player.pitch, pitch));
  }
}
