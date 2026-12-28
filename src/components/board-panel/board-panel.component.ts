import type { BoardEntry, ListId } from '../../board/board-file';
import { tickRateOf } from '../../board/board-file';
import { LIST_IDS } from '../../board/board-file.config';
import { readName } from '../../board/board-map';
import type { KeptRun } from '../../lib/game/run-shelf';
import { button, el } from '../../utils/dom';
import { count, seconds } from '../../utils/format';
import { BOARD_TEXT, LIST_NAMES, ROWS_SHOWN, moreRuns, timeOf } from './board-panel.config';
import type { BoardPanelHandlers, BoardPanelState } from './board-panel.types';

type Shown = Extract<BoardPanelState, { kind: 'board' }>;

/** The best runs of the map in the menu: watch them, race them, send your own. Everything from the board is only ever text. */
export class BoardPanel {
  readonly root = el('section', 'board');
  private readonly handlers: BoardPanelHandlers;

  constructor(handlers: BoardPanelHandlers) {
    this.handlers = handlers;
    this.root.ariaLabel = BOARD_TEXT.title;
    this.root.hidden = true;
  }

  show(state: BoardPanelState): void {
    this.root.hidden = state.kind === 'hidden';
    if (state.kind === 'hidden') this.root.replaceChildren();
    else if (state.kind === 'quiet') this.root.replaceChildren(el('p', 'note', state.message));
    else this.draw(state);
  }

  /** Beside the message that says what to do there, for browsers that open no page by themselves. */
  offerForm(address: string): void {
    const link = el('a', 'small', BOARD_TEXT.form);
    link.href = address;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    this.root.querySelector('.board-submit a')?.remove();
    this.root.querySelector('.board-submit')?.append(link);
  }

  private draw(shown: Shown): void {
    const { board, list } = shown;
    const { runs, count: all } = board.lists[list];
    const rows = runs.slice(0, ROWS_SHOWN).map((entry, index) => this.row(shown, entry, index + 1));
    const left = all - rows.length;
    const map = readName(board.map);
    this.root.replaceChildren(
      el('div', 'board-head', el('h2', '', BOARD_TEXT.title), ...this.lists(shown)),
      ...(map === null ? [] : [el('p', 'note', BOARD_TEXT.by(map.owner, board.mapVersion))]),
      rows.length === 0 ? el('p', 'note', BOARD_TEXT.empty) : el('ol', 'board-runs', ...rows),
      ...(rows.length > 0 && left > 0 ? [el('p', 'note', moreRuns(left))] : []),
      this.submit(shown),
      el('p', 'note', BOARD_TEXT.note),
    );
  }

  private lists(shown: Shown): readonly HTMLElement[] {
    return LIST_IDS.filter((list) => shown.hasCheckpoints || list === '64' || list === '128').map((list) => {
      const isOpen = list === shown.list;
      const node = button(isOpen ? 'segment on' : 'segment', LIST_NAMES[list], () => this.openList(list));
      node.ariaPressed = `${isOpen}`;
      return node;
    });
  }

  private openList(list: ListId): void {
    this.handlers.onList(list);
    // The button that was pressed is another one now.
    this.root.querySelector<HTMLElement>('.segment.on')?.focus({ preventScroll: true });
  }

  private row({ list, rival }: Shown, entry: BoardEntry, place: number): HTMLElement {
    const { onWatch, onRace } = this.handlers;
    const { user: { id, login }, ticks, teleports } = entry;
    const isRival = rival !== null && rival.person === id && rival.list === list;
    const details = teleports > 0 ? [el('small', '', count(teleports, 'TELEPORT').toLowerCase())] : [];
    return el(
      'li',
      'run',
      el('span', 'board-name', `${place}. ${login}`),
      el('span', 'board-time', timeOf(ticks, tickRateOf(list))),
      button('small', BOARD_TEXT.watch, () => onWatch(list, entry)),
      button('small', isRival ? BOARD_TEXT.stopRace : BOARD_TEXT.race, () => onRace(list, entry)),
      ...details,
    );
  }

  /** Nothing to send for a closed board, or before there is a run with the settings of the map. */
  private submit({ board: { isOpen }, own: { best, last } }: Shown): HTMLElement {
    if (!isOpen) return el('p', 'note', BOARD_TEXT.closed);
    const offer = (name: string, run: KeptRun | null): HTMLElement[] =>
      run === null || !run.result.finished || run.replay.header.movement !== undefined
        ? []
        : [button('small', `${name}, ${seconds(run.result.seconds)} s`, () => this.handlers.onSubmit(run))];
    return el('div', 'run board-submit', ...offer(BOARD_TEXT.submitBest, best), ...offer(BOARD_TEXT.submitLast, last === best ? null : last));
  }
}
