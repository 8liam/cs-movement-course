import type { Board, BoardEntry } from '../../board/board-file';
import type { RunKind } from '../../lib/game/run-shelf.config';
import type { KeptRun, Runs } from '../../lib/game/run-shelf';

export interface BoardPanelHandlers {
  readonly onList: (list: RunKind) => void;
  readonly onWatch: (list: RunKind, entry: BoardEntry) => void;
  /** Race this run, or stop when it is the one that is raced. */
  readonly onRace: (list: RunKind, entry: BoardEntry) => void;
  readonly onSubmit: (run: KeptRun) => void;
  /** The run as text into the clipboard, for a form that did not get it. */
  readonly onCopy: (run: KeptRun) => void;
  readonly onCopyLink: (run: KeptRun) => void;
}

/** A run of the player that went to the form. Nobody but them knows whether they pressed the button there. */
export interface SentRun {
  readonly run: KeptRun;
  readonly list: RunKind;
  /** The form again. */
  readonly address: string;
  /** Whether the run is in the form already. It is in the clipboard otherwise. */
  readonly hasRun: boolean;
  /**
   * waiting: it may come. late: it should have come by now.
   * Or the person whose row it is, once it is on the board.
   */
  readonly state: 'waiting' | 'late' | { readonly person: number };
}

/** hidden: nothing here has a board. quiet: one line that says why there is none to see. */
export type BoardPanelState =
  | { readonly kind: 'hidden' }
  | { readonly kind: 'quiet'; readonly message: string }
  | {
      readonly kind: 'board';
      readonly board: Board;
      readonly tickRate: 64 | 128;
      readonly hasCheckpoints: boolean;
      /** The list that is open. */
      readonly list: RunKind;
      /** The run that is raced, if it is one of this board. */
      readonly rival: { readonly list: RunKind; readonly person: number } | null;
      /** The runs of the player that could be sent. */
      readonly own: Runs;
      /** The last run that was sent to the open list. */
      readonly sent: SentRun | null;
      /** The number of the player on GitHub, when it is known. */
      readonly person: number | null;
      /** Where the player finds what came of their runs. */
      readonly answersAddress: string;
    };
