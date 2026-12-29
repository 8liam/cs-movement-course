import type { NoBoard } from '../../lib/viewer/run-loader';
import type { Speed } from '../../lib/viewer/viewer.config';
import { seconds } from '../../utils/format';

export const VIEWER_TEXT = {
  looking: 'Looking for the record',
  getting: 'Getting the run',
  preparing: 'Getting the run ready',
  nobody: 'Nobody has finished this map yet.',
  noRun: 'This run can not be read. The board may have changed a moment ago.',
  notFinished: 'This run does not reach the finish.',
  shared: 'Shared run',
  needs: 'Playing needs a mouse and a keyboard.',
  sendMe: 'Send me the link',
  again: 'Try again',
  copied: 'Link copied.',
  notCopied: 'The browser did not allow copying. Copy the address of this page.',
  play: 'Play',
  pause: 'Pause',
  restart: 'From the start',
  fromEyes: 'See through the eyes of the player',
  fromBehind: 'See the player from behind',
  share: 'Share',
  runs: 'Runs',
  choose: 'Choose another run',
  close: 'Close',
  maps: 'All maps',
  pick: 'Pick a map to watch its best run.',
  bar: 'Place in the run',
  speedGroup: 'Speed of the replay',
  unit: 'u/s',
  empty: 'Nobody is on this list yet.',
} as const;

/** Why there is no record to see. Only without an answer does it help to ask again. */
export const NO_BOARD_TEXT: Readonly<Record<NoBoard, string>> = {
  off: '',
  missing: 'This version of the map is not on the leaderboard.',
  offline: 'The leaderboard does not answer. Are you online?',
  broken: 'The leaderboard can not be read.',
};

export const SPEED_NAMES: Readonly<Record<Speed, string>> = { 0.5: '0.5x', 1: '1x', 2: '2x' };

/** Milliseconds that a short message stays. */
export const MESSAGE_MS = 3200;

/** Places on the bar are whole ticks. The time of day of a run is said like this. */
export function placeText(at: number, all: number): string {
  return `${seconds(at)} s of ${seconds(all)} s`;
}

/** Drawn on 24 by 24, as filled shapes. */
export const ICONS = {
  play: 'M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z',
  pause: 'M6 4h4.2v16H6zM13.8 4H18v16h-4.2z',
  restart: 'M5 4h3v6.6l10.5-6.9A1 1 0 0 1 20 4.5v15a1 1 0 0 1-1.5.8L8 13.4V20H5z',
  eyes: 'M12 5C6.5 5 2.6 9.3 1.2 12 2.6 14.700 6.5 19 12 19s9.400-4.300 10.800-7C21.400 9.300 17.500 5 12 5zm0 11.500a4.500 4.500 0 1 1 0-9 4.500 4.500 0 0 1 0 9zm0-2.300a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400z',
  behind: 'M12 2.500a3.700 3.700 0 1 1 0 7.400 3.700 3.700 0 0 1 0-7.400zM4.500 21.500c0-5.600 3-9.600 7.500-9.600s7.500 4 7.500 9.600z',
  share: 'M12 2l5.300 5.300-1.900 1.900-2-2V15h-2.800V7.200l-2 2-1.900-1.900zM4 11h4v2.700H6.700v5.600h10.600v-5.600H16V11h4v11H4z',
  close: 'M5.400 3.500 12 10.100l6.600-6.600 1.900 1.900L13.900 12l6.600 6.600-1.900 1.900L12 13.900l-6.600 6.600-1.900-1.900L10.100 12 3.500 5.400z',
  maps: 'M3 4h8v7H3zM13 4h8v7h-8zM3 13h8v7H3zM13 13h8v7h-8z',
} as const;
export type IconName = keyof typeof ICONS;
