import type { CheckProgress, Checker, StageMeasure, Stuck } from '../../check/check.types';
import type { MapFile } from '../map-file/map-file.types';
import type { BuiltRoom } from '../map/map.types';

/** Gets the engine when it is used for the first time. */
export type LoadChecker = () => Promise<Checker>;

/** A run that reached the finish. */
export interface FinishedRun {
  /** As `encodeReplay` writes it. */
  readonly text: string;
  readonly seconds: number;
}

/** What players finished in this browser. */
export interface PlayerRuns {
  /** The best run of a map, or null. */
  readonly load: (room: BuiltRoom, hash: string) => Promise<FinishedRun | null>;
}

/** What the check said about one version of a map. */
export interface Known {
  readonly bot: FinishedRun | null;
  /** The search gave up. */
  readonly open: { readonly stuck: readonly Stuck[]; readonly seconds: number } | null;
  /** Why there is nothing to check. */
  readonly refused: string | null;
  readonly measures: readonly StageMeasure[] | null;
  /** Searches that gave up. */
  readonly tries: number;
}

/** What the check needs from around the map. The answers in `memory`, by hash, outlive the open map. */
export interface CheckSurroundings {
  /** Null while there is no engine. */
  readonly loadChecker: LoadChecker | null;
  readonly runs: PlayerRuns;
  readonly memory: Map<string, Known>;
  readonly threads: number;
  readonly tickRate: () => 64 | 128;
}

/** search: is there a way? measure: how hard is it? */
export type WorkKind = 'search' | 'measure';

export interface CheckWork {
  readonly kind: WorkKind;
  /** When, as Date.now() gives it. */
  readonly begun: number;
  /** Null until it says something. */
  readonly progress: CheckProgress | null;
  /** The map changed since it began. */
  readonly isOld: boolean;
  /** The map it is about. */
  readonly map: MapFile;
}

/** All that can be said about the map as it is now. */
export interface CheckView extends Known {
  readonly map: MapFile;
  /** Is there an engine at all? */
  readonly canSearch: boolean;
  readonly player: FinishedRun | null;
  /** Nothing is known about this map, but there was an answer before it changed. */
  readonly isOld: boolean;
  readonly work: CheckWork | null;
  /** What went wrong in the last check, for people. */
  readonly problem: string | null;
}
