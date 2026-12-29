import { seconds } from '../../utils/format';

export const RUN_TEXT = {
  title: 'Your runs',
  submit: 'Submit',
  best: 'Best run',
  bestPro: 'Best Pro run',
  bestTp: 'Best TP run',
  last: 'Last run',
  watch: 'Watch',
  copy: 'Copy link',
  save: 'Save file',
  open: 'Watch a run from a file',
  copyFailed: 'The browser did not allow copying. Save the file instead.',
  nothingToWatch: 'No run to watch here yet',
  tooLong: 'Too long for a replay. The clock goes on.',
  notStored: 'Storage is full. This run is gone when you close the page.',
  stop: 'V or Esc: stop.  R: from the start.',
} as const;

/** From here on a link does not fit into a message of some chat apps. */
const LONG_LINK = 2000;

export function copied(link: string): string {
  if (link.length < LONG_LINK) return 'Link copied.';
  return `Link copied. It has ${link.length} characters, and some apps cut that off. A saved file always works.`;
}

/** For a run that is over and has no replay. */
export function unkept(time: number): string {
  return `${seconds(time)} s  NOT RECORDED`;
}

export function watching(finished: boolean, time: number): string {
  return finished ? `WATCHING ${seconds(time)} s` : 'WATCHING, NO FINISH';
}

/** Wherever a run is called checked, this is what it means. */
export function meaning(finished: boolean, time: number): string {
  return finished
    ? `Checked: these keys lead to the finish in ${seconds(time)} s. That does not prove that a person played them.`
    : 'Checked: these keys do not lead to the finish.';
}

export function unknownMap(map: string): string {
  return `This run is for the map "${map}", which is not here.`;
}
