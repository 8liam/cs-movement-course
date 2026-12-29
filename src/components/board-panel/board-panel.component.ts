import type { BoardEntry } from '../../board/board-file';
import { listIdOf } from '../../board/board-file';
import { readName } from '../../board/board-map';
import { placingOf } from '../../lib/game/placing';
import type { KeptRun } from '../../lib/game/run-shelf';
import { kindOf } from '../../lib/game/run-shelf';
import type { RunKind } from '../../lib/game/run-shelf.config';
import { button, el } from '../../utils/dom';
import { counted, seconds } from '../../utils/format';
import { BOARD_TEXT, LISTS, ROWS_SHOWN, SENT_TEXT, moreRuns, timeOf } from './board-panel.config';
import type { BoardPanelHandlers, BoardPanelState, SentRun } from './board-panel.types';

type Shown = Extract<BoardPanelState, { kind: 'board' }>;

function linkTo(className: string, text: string, address: string): HTMLElement {
  const link = el('a', className, text);
  link.href = address;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function sentBox(title: string, text: string, ...actions: HTMLElement[]): HTMLElement {
  const node = el('div', 'sent', el('b', '', title), el('p', '', text), el('div', 'sent-actions', ...actions));
  node.role = 'status';
  return node;
}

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

  private draw(shown: Shown): void {
    const { board, tickRate, list, hasCheckpoints, sent } = shown;
    const { runs, count: all } = board.lists[listIdOf(tickRate, list)];
    const rows = this.rows(shown, runs);
    const left = all - Math.min(runs.length, ROWS_SHOWN);
    const map = readName(board.map);
    const about = LISTS.find(({ kind }) => kind === list)?.note ?? '';
    this.root.replaceChildren(
      ...(sent === null ? [] : [this.sent(sent, shown)]),
      el('div', 'board-head', el('h2', '', BOARD_TEXT.title), ...(hasCheckpoints ? this.lists(list) : [])),
      ...(hasCheckpoints ? [el('p', 'note board-about', about)] : []),
      rows.length === 0 ? el('p', 'note', BOARD_TEXT.empty) : el('ol', 'board-runs', ...rows),
      ...(left > 0 ? [el('p', 'note', moreRuns(left))] : []),
      this.submit(shown),
      el('p', 'note', BOARD_TEXT.ticks(tickRate) + (map === null ? '' : BOARD_TEXT.by(map.owner, board.mapVersion))),
      el('p', 'note', BOARD_TEXT.note),
    );
  }

  private lists(open: RunKind): readonly HTMLElement[] {
    return LISTS.map(({ kind, name }) => {
      const node = button(kind === open ? 'segment on' : 'segment', name, () => this.openList(kind));
      node.ariaPressed = `${kind === open}`;
      return node;
    });
  }

  private openList(list: RunKind): void {
    this.handlers.onList(list);
    // The button that was pressed is another one now.
    this.root.querySelector<HTMLElement>('.board-head .segment.on')?.focus({ preventScroll: true });
  }

  /** The first runs, with one that is on its way where it would be. */
  private rows(shown: Shown, runs: readonly BoardEntry[]): readonly HTMLElement[] {
    const { sent, tickRate, board, list, person } = shown;
    if (sent === null || typeof sent.state === 'object') return runs.slice(0, ROWS_SHOWN).map((entry, index) => this.row(shown, entry, index + 1));
    const { ticks } = sent.run.result;
    const { place } = placingOf(board.lists[listIdOf(tickRate, list)], ticks, person);
    // Nobody has two runs on a list. The one that is there goes when this one comes.
    const others = runs.filter(({ user }) => user.id !== person);
    const rows = others.slice(0, ROWS_SHOWN).map((entry, index) => this.row(shown, entry, index + (place !== null && index >= place - 1 ? 2 : 1)));
    const own = el(
      'li',
      'run mine',
      el('span', 'board-name', el('b', '', place === null ? SENT_TEXT.you : `${place}. ${SENT_TEXT.you}`)),
      el('span', 'board-time', timeOf(ticks, tickRate)),
      el('small', '', SENT_TEXT.notYet),
    );
    return rows.toSpliced(place === null ? rows.length : place - 1, 0, own);
  }

  private row({ list, rival, sent, tickRate, person }: Shown, entry: BoardEntry, place: number): HTMLElement {
    const { onWatch, onRace } = this.handlers;
    const { user: { id, login }, ticks, teleports } = entry;
    const isRival = rival !== null && rival.person === id && rival.list === list;
    const isMine = id === person || (typeof sent?.state === 'object' && sent.state.person === id);
    const details = teleports > 0 ? [el('small', '', counted(teleports, 'teleport'))] : [];
    return el(
      'li',
      isMine ? 'run mine' : 'run',
      el('span', 'board-name', `${place}. ${login}`),
      el('span', 'board-time', timeOf(ticks, tickRate)),
      button('small', BOARD_TEXT.watch, () => onWatch(list, entry)),
      button('small', isRival ? BOARD_TEXT.stopRace : BOARD_TEXT.race, () => onRace(list, entry)),
      ...details,
    );
  }

  /** What the player still has to do, and later that it worked. */
  private sent({ run, address, hasRun, state }: SentRun, { board, tickRate, list, person, answersAddress }: Shown): HTMLElement {
    const shown = board.lists[listIdOf(tickRate, list)];
    if (typeof state === 'object') {
      const index = shown.runs.findIndex(({ user }) => user.id === state.person);
      return sentBox(
        index === 0 ? SENT_TEXT.record : index > 0 ? SENT_TEXT.place(index + 1) : SENT_TEXT.arrived,
        SENT_TEXT.there,
        button('play', SENT_TEXT.copyLink, () => this.handlers.onCopyLink(run)),
      );
    }
    const copy = button('small', SENT_TEXT.copy, () => this.handlers.onCopy(run));
    if (state === 'late') return sentBox(SENT_TEXT.late, SENT_TEXT.lateNote, linkTo('play', SENT_TEXT.answers, answersAddress), linkTo('small', SENT_TEXT.form, address), copy);
    const isFar = person === null && placingOf(shown, run.result.ticks, person).place === null;
    const what = hasRun ? SENT_TEXT.filled : SENT_TEXT.paste;
    return sentBox(SENT_TEXT.waiting, `${what} ${isFar ? SENT_TEXT.far : SENT_TEXT.after}`, linkTo('play', SENT_TEXT.form, address), copy);
  }

  /** Nothing to send for a closed board, or before there is a run of this kind with the settings of the map. */
  private submit({ board: { isOpen, lists }, own, list, sent, person, tickRate }: Shown): HTMLElement {
    if (!isOpen) return el('p', 'note', BOARD_TEXT.closed);
    const best = own[list];
    const there = lists[listIdOf(tickRate, list)].runs.find(({ user }) => user.id === person)?.ticks ?? Infinity;
    const offer = (name: string, run: KeptRun | null): HTMLElement[] => {
      const isOne = run !== null && run.result.finished && run.replay.header.movement === undefined && kindOf(run.result) === list && run.text !== sent?.run.text && run.result.ticks < there;
      return isOne ? [button('small', `${name}, ${seconds(run.result.seconds)} s`, () => this.handlers.onSubmit(run))] : [];
    };
    return el('div', 'run board-submit', ...offer(BOARD_TEXT.submitBest, best), ...offer(BOARD_TEXT.submitLast, own.last === best ? null : own.last));
  }
}
