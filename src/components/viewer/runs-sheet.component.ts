import type { Board } from '../../board/board-file';
import type { RunKind } from '../../lib/game/run-shelf.config';
import type { TickRate } from '../../lib/room/room.types';
import { rankedIn } from '../../lib/viewer/what-to-show';
import type { Ranked } from '../../lib/viewer/what-to-show';
import { button, el } from '../../utils/dom';
import { counted } from '../../utils/format';
import { BOARD_TEXT, LISTS, timeOf } from '../board-panel/board-panel.config';
import { IconButton } from './icon';
import { VIEWER_TEXT } from './viewer.config';

export interface ShownRuns {
  readonly board: Board;
  readonly tickRate: TickRate;
  readonly hasCheckpoints: boolean;
  /** The one that is on. */
  readonly current: Ranked | null;
}

/** The runs of the board, to choose from. Names in it are only ever text. */
export class RunsSheet {
  readonly root = el('dialog', 'viewer-sheet');
  private readonly body = el('div', 'viewer-sheet-body');
  private readonly onPick: (run: Ranked) => void;

  constructor(onPick: (run: Ranked) => void) {
    this.onPick = onPick;
    this.root.ariaLabel = VIEWER_TEXT.runs;
    this.root.append(
      el('header', '', el('h2', '', VIEWER_TEXT.runs), new IconButton('', 'close', VIEWER_TEXT.close, () => this.root.close()).root),
      this.body,
    );
    // A tap beside it. Inside of it the body or the head is what was hit.
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.root.close();
    });
  }

  open(shown: ShownRuns): void {
    this.draw(shown, shown.current?.kind ?? 'pro');
    this.root.showModal();
    this.body.scrollTop = 0;
  }

  close(): void {
    this.root.close();
  }

  private draw(shown: ShownRuns, kind: RunKind): void {
    const { board, tickRate, hasCheckpoints, current } = shown;
    const runs = rankedIn(board, tickRate, kind);
    const lists = LISTS.map(({ kind: other, name }) => {
      const node = button(other === kind ? 'viewer-segment on' : 'viewer-segment', name, () => this.draw(shown, other));
      node.ariaPressed = `${other === kind}`;
      return node;
    });
    const rows = runs.map((run) => {
      const { place, entry: { user, ticks, teleports } } = run;
      const isOn = current?.kind === kind && current.entry.user.id === user.id;
      const node = button(isOn ? 'viewer-run on' : 'viewer-run', '', () => {
        this.close();
        this.onPick(run);
      });
      if (isOn) node.ariaCurrent = 'true';
      const details = teleports > 0 ? [el('small', '', counted(teleports, 'teleport'))] : [];
      node.append(el('span', 'viewer-place', `${place}`), el('span', 'viewer-name', user.login, ...details), el('b', '', timeOf(ticks, tickRate)));
      return el('li', '', node);
    });
    this.body.replaceChildren(
      ...(hasCheckpoints ? [el('div', 'viewer-segments', ...lists)] : []),
      rows.length === 0 ? el('p', 'viewer-note', VIEWER_TEXT.empty) : el('ol', '', ...rows),
      el('p', 'viewer-note', BOARD_TEXT.note),
    );
  }
}
