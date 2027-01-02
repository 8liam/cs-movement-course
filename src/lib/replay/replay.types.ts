import type { JudgeProblem } from './replay.config';
import type { TickRate } from '../room/room.types';
import type { ReplayHeader } from './replay-schema';

/**
 * One run as keys and view. There is no position in it anywhere, so nothing in
 * a replay can put a player somewhere.
 */
export interface Replay {
  readonly header: ReplayHeader;
  /** For each tick the keys, as bits. */
  readonly keys: Uint16Array;
  /** For each tick the turn in counts of the mouse. */
  readonly yaw: Int32Array;
  readonly pitch: Int32Array;
}

/** What a recorder can not know by itself. */
export type RunAbout = Omit<ReplayHeader, 'version' | 'physics' | 'ticks'>;

/**
 * recording: every tick is kept.
 * finished: the run is over and complete.
 * too-long: it passed the limit, and nothing of it is kept.
 */
export type RecorderState = 'recording' | 'finished' | 'too-long';

export interface PlayOptions {
  /** The hash of the room that was given. */
  readonly hash: string;
  /** Stop after this many ticks, finished or not. */
  readonly maxTicks?: number;
}

export interface JudgeOptions {
  /** The hash of the room that was given. */
  readonly hash: string;
}

export type Judgement =
  | ({ readonly ok: true; readonly tickRate: TickRate } & Pick<PlayResult, 'ticks' | 'teleports' | 'falls' | 'stages' | 'checksum'>)
  | { readonly ok: false; readonly reason: JudgeProblem; readonly message: string };

export interface PlayResult {
  readonly finished: boolean;
  /** Ticks of the replay that were played, those before the clock too. Playing stops at the finish. */
  readonly played: number;
  /** The official time: the clock in ticks, from leaving the start to the finish. */
  readonly ticks: number;
  readonly seconds: number;
  readonly teleports: number;
  readonly falls: number;
  /** The clock in ticks at which each stage was reached. */
  readonly stages: readonly number[];
  /** The tick of the replay, from 0, in which the clock started. Null when it never did. */
  readonly firstTickRunning: number | null;
  /** Over the position, speed and view after every tick. The same in every browser and in Node. For finding differences: it is no proof. */
  readonly checksum: string;
}
