import { COMMAND_KEY } from '../help/help.config';
import { counted } from '../../../utils/format';

/** Milliseconds after the last letter until GitHub is asked about a name. */
export const TYPING_PAUSE = 400;

export const PUBLISH_TEXT = {
  title: 'Publish this map',
  about: 'Everybody can play it then, and it gets a leaderboard. You need a GitHub account.',

  before: 'Before you send it',
  hasStart: 'It has a start.',
  noStart: 'It has no start.',
  drawStart: 'Draw a start',
  hasFinish: 'It has a finish.',
  noFinish: 'It has no finish.',
  drawFinish: 'Draw a finish',
  noWarnings: 'There are no warnings.',
  noOthers: 'There are no other warnings.',
  warnings: (count: number) => (count === 1 ? '1 warning. You can send it all the same.' : `${count} warnings. You can send it all the same.`),
  showWarnings: 'Show',
  crowd: (count: number, most: number) => `There are ${count} solids in one place, and ${most} is the most.`,
  size: (bytes: number, most: number) => `The file has ${bytes} bytes, and ${most} is the most.`,
  looking: 'Looking if somebody finished it.',
  player: 'Somebody finished it in this browser.',
  bot: 'Only the bot finished it. Finish it yourself first, so you know that it is fun.',
  nobody: 'Nobody finished it in this browser yet. Do that first, or others may find that it can not be done.',
  play: 'Play it',
  check: 'Ask the bot',

  login: 'Your name on GitHub',
  name: 'Name of the file',
  goesTo: 'It will be at',
  isAt: 'It is at',
  fileGoesTo: 'The file will be at',
  fileIsAt: 'The file is at',
  incomplete: 'The address comes here when both names are right.',

  asking: 'Looking on GitHub.',
  new: 'Not published yet.',
  others: 'Your maps there. Click one to update it:',
  publishedAs: (version: number | null) => (version === null ? 'Published.' : `Published as version ${version}.`),
  onItsWay: 'It gets its page and its board a few minutes after the merge.',
  same: 'It is the same as the one here, so there is nothing to send.',
  looks: 'Yours looks different and plays the same. The version and the board stay.',
  plays: 'Yours plays in another way, so it becomes a new version with an empty board.',
  runsLeft: (runs: number) => ` ${counted(runs, 'run')} on the old one will no longer count.`,
  broken: 'There is a file with this name, and it can not be read. Yours takes its place.',
  taken: (by: string) => `This is the same map as ${by}, down to the last number. Two maps can not share a board.`,
  offline: 'GitHub does not answer, so it is not known if this map is there already. You can still publish it.',

  licence: 'Send only a map that you made. By sending it you agree that it is under the MIT licence, like all maps there.',
  publish: 'Publish on GitHub',
  update: 'Update on GitHub',
  copy: 'Copy the file',
  copied: 'The file is in the clipboard.',
  copyFailed: 'The browser did not allow copying. Click into the text, copy all of it, and open GitHub after that.',
  text: 'Text of the file',
  close: 'Close',
  pulls: 'Your pull requests',

  sentBefore: 'You opened GitHub for this map. It is published when your pull request is merged.',
  showSteps: 'Show the steps',

  stepsTitle: 'Now on GitHub',
  stepsAbout: 'A page of GitHub opened in another tab. Do this there:',
  stepsManual: 'The browser did not allow copying. Click into the text and copy all of it. Then open GitHub and do this there:',
  again: 'Open GitHub again',
  open: 'Open GitHub',
  back: 'Back',
  after: 'Then a check reads the map. If this is your first one, the owner has to start the check. A person looks at the map and merges it. A few minutes later it is here:',
  isThere: 'Does GitHub say that this file already exists?',
  updateInstead: 'Update it instead',
} as const;

export const STEP_TEXT = {
  fork: 'Sign in if GitHub asks. If you see "Fork this repository", press it. That makes a copy of your own.',
  filled: 'The map is filled in. If the large field is empty, click into it and paste.',
  filledOnly: 'The map is filled in. If the large field is empty, press "Copy the file" here and paste it there.',
  paste: 'Click into the large empty field and paste. The map is in your clipboard.',
  pasteOver: (isMac: boolean) => `Click into the text. Select all of it with ${isMac ? COMMAND_KEY.mac : COMMAND_KEY.other} A, and paste. The map is in your clipboard.`,
  propose: 'Press "Commit changes...", then "Propose changes".',
  request: 'Press "Create pull request". Fill in the text, and press "Create pull request" again.',
} as const;
