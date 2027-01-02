import type { TickRate } from '../room/room.types';
import type { RunKind } from './run-shelf.config';

/** A run by its clock, in ticks. */
export interface Clocked {
  readonly ticks: number;
  /** The clock at which each stage was reached. Null while it is not known. */
  readonly stages: readonly number[] | null;
}

/** The run that a player is compared with. */
export interface Against extends Clocked {
  /** rival: the one that is raced. best: their own. record: the first one on the board. */
  readonly kind: 'rival' | 'best' | 'record';
  readonly list: RunKind;
  /** Whose it is, or null for the player. */
  readonly login: string | null;
}

/** The clock at a stage or at the finish. */
export interface Split {
  /** From 1. Null at the finish. */
  readonly stage: number | null;
  readonly ticks: number;
  readonly tickRate: TickRate;
  /** The other run at the same place, or null when there is none or its clock there is not known. */
  readonly than: number | null;
  readonly against: Against | null;
}

/** From one stage to the next. */
export interface StageRow {
  /** Where it ends. Null for the finish. */
  readonly stage: number | null;
  readonly ticks: number;
  readonly than: number | null;
  /** The best time ever for this part, this run included. */
  readonly best: number;
  /** This run was faster here than any before it. */
  readonly isNew: boolean;
}

export interface StageTable {
  readonly rows: readonly StageRow[];
  readonly ticks: number;
  readonly tickRate: TickRate;
  /** The time of the other run, or null without one. */
  readonly than: number | null;
  readonly against: Against | null;
  /** The best times of all parts together. */
  readonly bestTogether: number;
}
