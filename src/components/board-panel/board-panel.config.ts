import { BOARD_LIMITS } from '../../board/board-file.config';
import type { SourceProblem } from '../../board/board-source';
import type { RunKind } from '../../lib/game/run-shelf.config';
import type { TickRate } from '../../lib/room/room.types';
import { perSecond } from '../../lib/room/tick-rate';
import { ordinal, seconds } from '../../utils/format';

/** Runs in sight. The others are in the repository. */
export const ROWS_SHOWN = 10;

export const BOARD_TEXT = {
  title: 'Leaderboard',
  /** Boards from before 0.4.0 have no version. */
  about: (tickRate: TickRate, version: number | undefined) => `${version === undefined ? '' : `Version ${version} of the map. `}${tickRate} ticks.`,
  loading: 'Looking for the leaderboard of this map.',
  empty: 'Nobody is on this list yet.',
  watch: 'Watch',
  race: 'Race',
  note: 'Checked by playing the keys again. That does not prove that a person pressed them.',
  closed: 'This map has another version now. This leaderboard stays as it is and takes no more runs.',
  tooLong: `This run is too long to submit. It can have ${BOARD_LIMITS.run} characters.`,
  copyFailed: 'The browser did not allow copying, so the run could not be put into the clipboard.',
  copied: 'The run is in the clipboard.',
  racing: (login: string) => `You race ${login}. Press Play.`,
  notRacing: (login: string) => `You do not race ${login} any more.`,
  noRun: 'This run can not be read. The leaderboard may have changed a moment ago.',
} as const;

/** One quiet line where the board would be. The game goes on as it is. */
export const QUIET_TEXT: Readonly<Record<SourceProblem, string>> = {
  missing: 'This version of the map is not on the leaderboard.',
  offline: 'The leaderboard does not answer.',
  broken: 'The leaderboard can not be read.',
};

/** In a map with checkpoints. Others have one list. */
export const LISTS = [
  { kind: 'pro', name: 'Pro', note: 'Pro is for runs without a teleport.' },
  { kind: 'tp', name: 'TP', note: 'TP is for runs with at least one teleport.' },
] as const satisfies readonly { readonly kind: RunKind; readonly name: string; readonly note: string }[];

/** For a run on its way to the board. */
export const SENT_TEXT = {
  waiting: 'One step left',
  filled: 'Your run is filled in on GitHub. Press "Create" there.',
  paste: 'Your run is in the clipboard. Paste it into the field "Run" on GitHub and press "Create" there.',
  after: 'This page says when the run is on the leaderboard, a few minutes later.',
  /** The page may only see it when it knows who the player is. */
  far: `The leaderboard shows the first ${BOARD_LIMITS.shown}, and your run would be behind them. So look at your issue on GitHub for the answer.`,
  late: 'Your run is not there yet',
  lateNote: 'If you pressed "Create", your issue on GitHub says why. If not, you still can.',
  record: 'You hold the record',
  place: (place: number) => `You are ${ordinal(place)}`,
  arrived: 'It worked',
  there: 'Your run was checked and is on the leaderboard.',
  form: 'Open GitHub again',
  answers: 'Your runs on GitHub',
  copy: 'Copy the run',
  copyLink: 'Copy link',
  /** Over the game, for somebody who plays on. */
  toast: (place: number | null) => (place === null ? 'YOUR RUN IS ON THE BOARD' : `ON THE BOARD: ${ordinal(place)}`),
  you: 'You',
  notYet: 'not on the leaderboard yet',
} as const;

/** Rounded up as everywhere. */
export function timeOf(ticks: number, tickRate: TickRate): string {
  return seconds(ticks / perSecond(tickRate));
}

export function moreRuns(count: number): string {
  return `And ${count} more.`;
}
