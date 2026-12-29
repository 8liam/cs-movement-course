import type { BoardEntry } from '../../board/board-file';
import { listIdOf } from '../../board/board-file';
import { placingOf } from '../../lib/game/placing';
import type { RunKind } from '../../lib/game/run-shelf.config';
import { button, el, redraw } from '../../utils/dom';
import { counted } from '../../utils/format';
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

function sentPart(title: string, text: string, ...actions: HTMLElement[]): readonly HTMLElement[] {
  return [el('h2', '', title), el('p', '', text), el('div', 'buttons', ...actions)];
}

/** The best runs of the map in the menu, to watch and to race. Everything from the board is only ever text. */
export class BoardPanel {
  readonly root = el('section', 'part board');
  /** What is left to do for a run that was sent, or how it went. */
  readonly sentRoot = el('section', 'part sent');
  private readonly handlers: BoardPanelHandlers;

  constructor(handlers: BoardPanelHandlers) {
    this.handlers = handlers;
    this.root.ariaLabel = BOARD_TEXT.title;
    this.root.hidden = true;
    this.sentRoot.role = 'status';
    this.sentRoot.hidden = true;
  }

  show(state: BoardPanelState): void {
    this.root.hidden = state.kind === 'hidden';
    this.sentRoot.hidden = state.kind !== 'board' || state.sent === null;
    if (state.kind === 'hidden') this.root.replaceChildren();
    else if (state.kind === 'quiet') this.root.replaceChildren(el('p', 'note', state.message));
    else this.draw(state);
  }

  private draw(shown: Shown): void {
    const { board, tickRate, list, hasCheckpoints, sent } = shown;
    const { runs, count: all } = board.lists[listIdOf(tickRate, list)];
    const rows = this.rows(shown, runs);
    const left = all - Math.min(runs.length, ROWS_SHOWN);
    const notes = [
      ...(hasCheckpoints ? LISTS.map(({ note }) => note) : []),
      BOARD_TEXT.about(tickRate, board.mapVersion),
      BOARD_TEXT.note,
    ];
    redraw(this.sentRoot, sent === null ? [] : this.sent(sent, shown));
    redraw(this.root, [
      el('div', 'part-head', el('h2', '', BOARD_TEXT.title), ...(hasCheckpoints ? [el('div', 'segments', ...this.lists(list))] : [])),
      rows.length === 0 ? el('p', '', BOARD_TEXT.empty) : el('ol', 'board-runs', ...rows),
      ...(left > 0 ? [el('p', '', moreRuns(left))] : []),
      ...(board.isOpen ? [] : [el('p', '', BOARD_TEXT.closed)]),
      el('div', 'note board-notes', ...notes.map((note) => el('p', '', note))),
    ]);
  }

  private lists(open: RunKind): readonly HTMLElement[] {
    return LISTS.map(({ kind, name }) => {
      const node = button('segment', name, () => this.handlers.onList(kind));
      node.ariaPressed = `${kind === open}`;
      return node;
    });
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
      el('span', 'board-place', place === null ? '' : `${place}`),
      el('span', 'board-name', SENT_TEXT.you, el('small', '', SENT_TEXT.notYet)),
      el('span', 'board-time', timeOf(ticks, tickRate)),
    );
    return rows.toSpliced(place === null ? rows.length : place - 1, 0, own);
  }

  private row({ list, rival, sent, tickRate, person }: Shown, entry: BoardEntry, place: number): HTMLElement {
    const { onWatch, onRace } = this.handlers;
    const { user: { id, login }, ticks, teleports } = entry;
    const isRival = rival !== null && rival.person === id && rival.list === list;
    const isMine = id === person || (typeof sent?.state === 'object' && sent.state.person === id);
    const race = button('button button-dense', BOARD_TEXT.race, () => onRace(list, entry));
    race.ariaPressed = `${isRival}`;
    const name = el('span', 'board-name', login, ...(teleports > 0 ? [el('small', '', counted(teleports, 'teleport'))] : []));
    name.title = login;
    return el(
      'li',
      isMine ? 'run mine' : 'run',
      el('span', 'board-place', `${place}`),
      name,
      el('span', 'board-time', timeOf(ticks, tickRate)),
      el('div', 'buttons', button('button button-dense', BOARD_TEXT.watch, () => onWatch(list, entry)), race),
    );
  }

  /** What the player still has to do, and later that it worked. */
  private sent({ run, address, hasRun, state }: SentRun, { board, tickRate, list, person, answersAddress }: Shown): readonly HTMLElement[] {
    const shown = board.lists[listIdOf(tickRate, list)];
    if (typeof state === 'object') {
      const index = shown.runs.findIndex(({ user }) => user.id === state.person);
      return sentPart(
        index === 0 ? SENT_TEXT.record : index > 0 ? SENT_TEXT.place(index + 1) : SENT_TEXT.arrived,
        SENT_TEXT.there,
        button('button', SENT_TEXT.copyLink, () => this.handlers.onCopyLink(run)),
      );
    }
    const copy = button('button', SENT_TEXT.copy, () => this.handlers.onCopy(run));
    if (state === 'late') return sentPart(SENT_TEXT.late, SENT_TEXT.lateNote, linkTo('button', SENT_TEXT.answers, answersAddress), linkTo('button', SENT_TEXT.form, address), copy);
    const isFar = person === null && placingOf(shown, run.result.ticks, person).place === null;
    const what = hasRun ? SENT_TEXT.filled : SENT_TEXT.paste;
    return sentPart(SENT_TEXT.waiting, `${what} ${isFar ? SENT_TEXT.far : SENT_TEXT.after}`, linkTo('button', SENT_TEXT.form, address), copy);
  }
}
