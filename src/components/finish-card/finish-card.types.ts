import type { RunKind } from '../../lib/game/run-shelf.config';
import type { Placing } from '../../lib/game/placing';
import type { TickRate } from '../../lib/room/room.types';

/** Somebody just finished their best run of this kind. */
export interface Finish {
  readonly kind: RunKind;
  /** Whether a run can be with or without teleports here. */
  readonly hasCheckpoints: boolean;
  readonly ticks: number;
  readonly tickRate: TickRate;
  readonly teleports: number;
  readonly falls: number;
  /** The best of this kind before, in seconds. */
  readonly before: number | undefined;
  /** The one who is raced, if any. */
  readonly rival: { readonly login: string; readonly ticks: number } | null;
  /** Null while there is no board that takes runs. */
  readonly placing: Placing | null;
  /** Null when there is nowhere to send it. too-long: it does not fit into the form. slower: the player has one there that is as fast. */
  readonly sending: 'possible' | 'too-long' | 'slower' | null;
}

export interface FinishWords {
  readonly word: string;
  readonly isRecord: boolean;
  readonly time: string;
  readonly lines: readonly string[];
  /** What Enter does, or null when it does nothing. */
  readonly send: string | null;
}
