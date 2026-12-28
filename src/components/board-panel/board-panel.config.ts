import type { ListId } from '../../board/board-file';
import { BOARD_LIMITS } from '../../board/board-file.config';
import type { SourceProblem } from '../../board/board-source';
import { seconds } from '../../utils/format';

/** Runs in sight. The others are in the repository. */
export const ROWS_SHOWN = 10;

export const BOARD_TEXT = {
  title: 'Leaderboard',
  /** Boards from before 0.4.0 have no number. */
  by: (owner: string, version: number | undefined) => `Map by ${owner}${version === undefined ? '' : `, version ${version}`}`,
  loading: 'Looking for the board of this map.',
  empty: 'Nobody is on this list yet.',
  watch: 'Watch',
  race: 'Race',
  stopRace: 'Stop racing',
  note: 'Checked by playing the keys again. That does not prove that a person pressed them.',
  closed: 'This map has another version now. This board stays as it is and takes no more runs.',
  submitBest: 'Submit best',
  submitLast: 'Submit last',
  form: 'Open the form',
  tooLong: `This run is too long to submit. It can have ${BOARD_LIMITS.run} characters.`,
  copyFailed: 'The browser did not allow copying, so the run could not be put into the clipboard.',
  copied: 'The run is in the clipboard. Paste it into the form on GitHub, into the field "Run".',
  racing: (login: string) => `You race ${login}. Press Play.`,
  noRun: 'This run can not be read. The board may have changed a moment ago.',
} as const;

/** One quiet line where the board would be. The game goes on as it is. */
export const QUIET_TEXT: Readonly<Record<SourceProblem, string>> = {
  missing: 'This version of the map is not on the leaderboard.',
  offline: 'The leaderboard does not answer.',
  broken: 'The leaderboard can not be read.',
};

export const LIST_NAMES: Readonly<Record<ListId, string>> = {
  '64': '64 ticks',
  '128': '128 ticks',
  '64-teleports': '64, teleports',
  '128-teleports': '128, teleports',
};

/** Ticks divided by a tick rate are exact, and are rounded up as everywhere. */
export function timeOf(ticks: number, tickRate: number): string {
  return `${seconds(ticks / tickRate)} s`;
}

export function moreRuns(count: number): string {
  return `And ${count} more.`;
}
