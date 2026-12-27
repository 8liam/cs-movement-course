import type { Board, BoardEntry, ListId } from '../../board/board-file';
import type { KeptRun, Runs } from '../../lib/game/run-shelf';

export interface BoardPanelHandlers {
  readonly onList: (list: ListId) => void;
  readonly onWatch: (list: ListId, entry: BoardEntry) => void;
  /** Race this run, or stop when it is the one that is raced. */
  readonly onRace: (list: ListId, entry: BoardEntry) => void;
  readonly onSubmit: (run: KeptRun) => void;
}

/** hidden: nothing here has a board. quiet: one line that says why there is none to see. */
export type BoardPanelState =
  | { readonly kind: 'hidden' }
  | { readonly kind: 'quiet'; readonly message: string }
  | {
      readonly kind: 'board';
      readonly board: Board;
      readonly hasCheckpoints: boolean;
      /** The list that is open. */
      readonly list: ListId;
      /** The run that is raced, if it is one of this board. */
      readonly rival: { readonly list: ListId; readonly person: number } | null;
      /** The runs of the player that could be sent. */
      readonly own: Runs;
    };
