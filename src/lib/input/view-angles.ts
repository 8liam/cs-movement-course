import { PITCH_CLAMP } from '@unsurf/cs-movement';
import type { PlayerController } from '@unsurf/cs-movement';
import { MAX_TURN } from './view-angles.config';

/** A change of the view in whole counts of the mouse. Positive turns left and up. */
export interface Turn {
  readonly yaw: number;
  readonly pitch: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Where the player looks: always `base + counts * unit`, in degrees. The counts
 * are whole numbers, so a replay that holds them holds the exact view.
 */
export class ViewAngles {
  /** Degrees for one count. */
  private unit: number;
  private baseYaw = 0;
  private basePitch = 0;
  private yawCounts = 0;
  private pitchCounts = 0;
  /** Counts when the last tick took its turn. */
  private takenYaw = 0;
  private takenPitch = 0;
  /** Parts of a count that some browsers report. They wait here for the rest of it. */
  private restYaw = 0;
  private restPitch = 0;

  constructor(unit: number) {
    this.unit = unit;
  }

  get yaw(): number {
    return this.baseYaw + this.yawCounts * this.unit;
  }

  get pitch(): number {
    return this.basePitch + this.pitchCounts * this.unit;
  }

  /** Only between runs: a run has one unit. */
  setUnit(unit: number): void {
    this.unit = unit;
    this.rebase(this.yaw, this.pitch);
  }

  /** The game put the player somewhere, looking this way. Turns from before are gone. */
  rebase(yaw: number, pitch: number): void {
    this.baseYaw = yaw;
    this.basePitch = pitch;
    this.yawCounts = 0;
    this.pitchCounts = 0;
    this.takenYaw = 0;
    this.takenPitch = 0;
  }

  /** Counts can come in fractions. Only whole ones ever move the view. */
  turn(yaw: number, pitch: number): void {
    this.restYaw += yaw;
    this.restPitch += pitch;
    const wholeYaw = Math.trunc(this.restYaw);
    const wholePitch = Math.trunc(this.restPitch);
    this.restYaw -= wholeYaw;
    this.restPitch -= wholePitch;
    this.yawCounts = clamp(this.yawCounts + wholeYaw, this.takenYaw - MAX_TURN, this.takenYaw + MAX_TURN);
    const lowest = Math.min(0, Math.ceil((-PITCH_CLAMP - this.basePitch) / this.unit));
    const highest = Math.max(0, Math.floor((PITCH_CLAMP - this.basePitch) / this.unit));
    this.pitchCounts = clamp(
      this.pitchCounts + wholePitch,
      Math.max(lowest, this.takenPitch - MAX_TURN),
      Math.min(highest, this.takenPitch + MAX_TURN),
    );
  }

  /** The turn since the last call, for the tick that is about to run. */
  takeTurn(): Turn {
    const turn = { yaw: this.yawCounts - this.takenYaw, pitch: this.pitchCounts - this.takenPitch };
    this.takenYaw = this.yawCounts;
    this.takenPitch = this.pitchCounts;
    return turn;
  }

  /** Writes the view to the player. Besides the game putting a player somewhere, nothing else does. */
  apply(player: PlayerController): void {
    player.yaw = this.yaw;
    player.pitch = this.pitch;
  }
}
