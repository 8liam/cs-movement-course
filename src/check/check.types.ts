import type { Point } from '../lib/geometry/geometry.types';
import type { MapFile } from '../lib/map-file/map-file.types';

export interface CheckRequest {
  readonly map: MapFile;
  /** The same seed searches the same way. Another one may find what this one did not. */
  readonly seed: number;
  /** Seconds after which the search gives up. */
  readonly patience: number;
  /** Also measures how hard each stage is, after a run was found. Takes minutes. */
  readonly measures: boolean;
  /** Runs at once. */
  readonly threads: number;
  /** A finished run of this very map, as `encodeReplay` writes it. How hard it is gets measured along its way. */
  readonly run?: string;
}

/** Stages go from 0, which begins at the spawn. */
export type CheckProgress =
  | { readonly kind: 'searching'; readonly stage: number; readonly stages: number; readonly found: number }
  | { readonly kind: 'joining' }
  | { readonly kind: 'proven'; readonly proof: Proof }
  | { readonly kind: 'measuring'; readonly stage: number; readonly stages: number };

/** A run that finishes the map by the rules, within the limits of a hand. */
export interface Proof {
  /** As `encodeReplay` writes it, so the game can play it and `judgeRun` says yes to it. */
  readonly replay: string;
  /** The official time in ticks. */
  readonly ticks: number;
}

/** Where the search got no further. */
export interface Stuck {
  readonly stage: number;
  /** The place the closest tries started from and wanted to get to, when there is one. */
  readonly from: Point | null;
  readonly to: Point | null;
}

/** By the share of tries with a person's errors that work, compared with levels that exist. Never more exact than this. */
export type Hardness = 'easy' | 'medium' | 'hard';

export interface StageMeasure {
  readonly stage: number;
  /** Null when it could not be measured. */
  readonly hardness: Hardness | null;
  /** What was measured: this many of so many tries got through. */
  readonly worked: number;
  readonly tries: number;
}

export type CheckAnswer =
  /** `measures` is empty unless it was asked for, and always for a map with moving platforms. */
  | { readonly kind: 'proven'; readonly hash: string; readonly proof: Proof; readonly measures: readonly StageMeasure[] }
  /** Not found is not impossible. */
  | { readonly kind: 'open'; readonly hash: string; readonly stuck: readonly Stuck[]; readonly seconds: number }
  /** There is nothing to check, for example without a finish. For people. */
  | { readonly kind: 'refused'; readonly message: string };

export interface CheckOptions {
  readonly onProgress?: (progress: CheckProgress) => void;
  /** Ends the check at once, with an AbortError, and leaves no thread behind. */
  readonly signal?: AbortSignal;
}

export type Checker = (request: CheckRequest, options?: CheckOptions) => Promise<CheckAnswer>;
