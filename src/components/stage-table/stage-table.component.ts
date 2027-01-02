import type { StageRow, StageTable as Table } from '../../lib/game/stage-compare.types';
import { el } from '../../utils/dom';
import { TABLE_TEXT, compare, rowsToShow, timeOf } from './stage-table.config';
import type { TickRate } from '../../lib/room/room.types';

/** The time for each part of a finished run. Under the clock, until the player goes on. Everything in it is only ever text. */
export class StageTable {
  readonly root = el('section', 'plate stage-table');

  constructor() {
    this.root.hidden = true;
  }

  /** `name` is the run that it is compared with, or null for none. */
  show(table: Table | null, name: string | null): void {
    this.root.hidden = table === null;
    if (table === null) {
      this.root.replaceChildren();
      return;
    }
    const { ticks, than, tickRate, bestTogether } = table;
    const rows = rowsToShow(table);
    const left = table.rows.length - rows.length;
    const head = el('tr', '', ...[TABLE_TEXT.part, TABLE_TEXT.time, ...(than === null ? [] : [TABLE_TEXT.gap]), TABLE_TEXT.best].map((text) => el('th', '', text)));
    this.root.replaceChildren(
      el('b', '', TABLE_TEXT.title),
      el(
        'table',
        '',
        el('thead', '', head),
        el('tbody', '', ...rows.map((row) => this.row(row, tickRate, than !== null))),
        el('tfoot', '', el('tr', '', el('th', '', TABLE_TEXT.all), el('td', '', timeOf(ticks, tickRate)), ...this.gap(ticks, than, tickRate, than !== null), el('td', '', timeOf(bestTogether, tickRate)))),
      ),
      ...(left === 0 ? [] : [el('p', '', TABLE_TEXT.more(left))]),
      ...(name === null ? [] : [el('p', '', TABLE_TEXT.compared(name))]),
    );
  }

  private row({ stage, ticks, than, best, isNew }: StageRow, tickRate: TickRate, isCompared: boolean): HTMLElement {
    return el(
      'tr',
      '',
      el('th', '', stage === null ? TABLE_TEXT.finish : TABLE_TEXT.stage(stage)),
      el('td', '', timeOf(ticks, tickRate)),
      ...this.gap(ticks, than, tickRate, isCompared),
      el('td', isNew ? 'is-new' : '', timeOf(best, tickRate)),
    );
  }

  private gap(ticks: number, than: number | null, tickRate: TickRate, isCompared: boolean): HTMLElement[] {
    if (!isCompared) return [];
    if (than === null) return [el('td', '')];
    const { text, state } = compare(ticks, than, tickRate);
    return [el('td', state, text)];
  }
}
