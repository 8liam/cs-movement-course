import type { Turn } from '../input/view-angles';
import { PHYSICS_VERSION } from '../sandbox/sandbox.config';
import { REPLAY_LIMITS, REPLAY_VERSION } from './replay.config';
import type { RecorderState, Replay, RunAbout } from './replay.types';

/** Keeps the keys and turns of every tick since the player was last on the spawn. */
export class RunRecorder {
  private readonly maxTicks: number;
  private current: RecorderState = 'recording';
  private keys: number[] = [];
  private yaw: number[] = [];
  private pitch: number[] = [];

  constructor(maxTicks: number = REPLAY_LIMITS.ticks) {
    this.maxTicks = maxTicks;
  }

  get state(): RecorderState {
    return this.current;
  }

  /** The player is on the spawn. */
  restart(): void {
    this.current = 'recording';
    this.forget();
  }

  /**
   * Call before every tick, with what the tick is given. Does nothing after the
   * finish and past the limit. False on the one tick that passes the limit.
   */
  add(keys: number, turn: Turn): boolean {
    if (this.current !== 'recording') return true;
    if (this.keys.length >= this.maxTicks) {
      this.current = 'too-long';
      this.forget();
      return false;
    }
    this.keys.push(keys);
    this.yaw.push(turn.yaw);
    this.pitch.push(turn.pitch);
    return true;
  }

  /** The tick that was added last reached the finish. Gives the run, or null when it was too long or already over. */
  finish(about: RunAbout): Replay | null {
    if (this.current !== 'recording' || this.keys.length === 0) return null;
    this.current = 'finished';
    const replay: Replay = {
      header: {
        version: REPLAY_VERSION,
        ...about,
        map: about.map.slice(0, REPLAY_LIMITS.map),
        physics: PHYSICS_VERSION,
        ticks: this.keys.length,
      },
      keys: Uint16Array.from(this.keys),
      yaw: Int32Array.from(this.yaw),
      pitch: Int32Array.from(this.pitch),
    };
    this.forget();
    return replay;
  }

  private forget(): void {
    this.keys = [];
    this.yaw = [];
    this.pitch = [];
  }
}
