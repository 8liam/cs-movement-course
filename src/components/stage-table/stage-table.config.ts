import type { StageRow, StageTable } from '../../lib/game/stage-compare.types';
import type { TickRate } from '../../lib/room/room.types';
import { perSecond } from '../../lib/room/tick-rate';
import { difference, seconds } from '../../utils/format';
import type { ComparedTime } from './stage-table.types';

export const TABLE_TEXT = {
  title: 'Stages',
  part: 'To',
  time: 'Time',
  gap: '+/-',
  best: 'Best',
  stage: (stage: number) => `Stage ${stage}`,
  finish: 'Finish',
  all: 'All',
  compared: (name: string) => `+/- is against ${name}.`,
  more: (rows: number) => `${rows} more, where less was won or lost.`,
} as const;

/** The most rows that fit on a small screen. */
export const SHOWN_ROWS = 12;

/** A time against another one, with a sign and a colour. */
export function compare(ticks: number, than: number, tickRate: TickRate): ComparedTime {
  const rate = perSecond(tickRate);
  return {
    text: difference(ticks / rate, than / rate, rate),
    state: ticks < than ? 'ahead' : ticks > than ? 'behind' : 'even',
  };
}

/** How much this part made of the difference. */
function weightOf({ ticks, than, best }: StageRow): number {
  return Math.abs(ticks - (than ?? best));
}

/** All of them, or those that made the most of a difference. In the order of the map. */
export function rowsToShow({ rows }: StageTable): readonly StageRow[] {
  if (rows.length <= SHOWN_ROWS) return rows;
  const shown = new Set(rows.toSorted((a, b) => weightOf(b) - weightOf(a)).slice(0, SHOWN_ROWS));
  return rows.filter((row) => shown.has(row));
}

export function timeOf(ticks: number, tickRate: TickRate): string {
  return seconds(ticks / perSecond(tickRate));
}
