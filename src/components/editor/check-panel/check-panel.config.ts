import type { Hardness } from '../../../check/check.types';

export const CHECK_TEXT = {
  question: 'Check map',
  note: 'You can save, play and share it all the same.',
  short: {
    player: 'Done by a player',
    bot: 'Done by the bot',
    open: 'No way found',
    old: 'The map changed',
    none: 'Not checked',
    refused: 'Nothing to check',
    search: 'Checking',
    measure: 'Measuring',
  },

  none: 'Can this map be finished?',
  noneLines: ['A bot can look for a way from the spawn to the finish, with no more than a person can do. You can go on building meanwhile.'],
  check: 'Let the bot try',
  tryIt: 'Try it yourself',

  player: (time: string) => `Somebody finished this map here in ${time} s.`,
  watchPlayer: 'Watch the player',
  askBot: 'The bot can look for a way too. It may find a skip you did not mean.',
  checkToo: 'Let the bot try',

  bot: (time: string) => `The bot got to the finish in ${time} s, with no more than a person can do.`,
  skips: 'It takes the easiest way it finds. Watch it to see if there is a skip you did not mean.',
  watchBot: 'Watch the bot',

  gaveUp: (seconds: number) => `The bot searched for ${seconds === 1 ? '1 second' : `${seconds} seconds`} and found no way through. That does not mean that it can not be done.`,
  gaveUpToo: (seconds: number) => `The bot found no way of its own in ${seconds === 1 ? '1 second' : `${seconds} seconds`}.`,
  stuck: (stage: string) => `It got stuck here: ${stage}.`,
  notJoined: 'It can do each stage by itself, but it found no run that does them all in one go.',
  platforms: 'The bot is weak with moving platforms, where the moment counts. A player may well do it.',
  stuckInMap: 'The picture shows how far it got.',
  look: 'Go to the place',
  lookOf: (stage: string) => `Go to the place in ${stage}`,
  longer: 'Search longer, in another way',

  old: 'The map changed since',
  oldLines: ['The last answer was for the map before the change. Undo brings it back.'],
  again: 'Check again',

  search: 'The bot looks for a way',
  measure: 'The bot tries how hard it is',
  goOn: 'You can go on building.',
  oldWork: 'The map changed since. This is still about the map from before.',
  stop: 'Stop',
  since: (time: string) => `${time} so far.`,
  begins: 'Getting ready.',
  searching: (stage: string, number: number, stages: number) => (stages === 1 ? 'Looking for a way through the map.' : `Looking for a way through ${stage}. That is ${number} of ${stages}.`),
  joining: 'Joining the stages to one run.',
  proven: 'Found a way to the finish.',
  measuring: (stage: string, number: number, stages: number) => (stages === 1 ? 'Playing the map again and again.' : `Playing ${stage} again and again. That is ${number} of ${stages}.`),

  howHard: 'How hard is it?',
  howHardNote: 'The bot plays it many times with the mistakes of a person. That takes less than a minute on a small map, and more than ten on a long one.',
  hardness: 'How hard it is',
  measured: (worked: number, tries: number) => `The bot got through in ${worked} of ${tries} tries with the mistakes of a person.`,
  notMeasured: 'This stage could not be measured.',
  rough: 'This is about the easiest way the bot found, and that can be a skip. It is a rough guide that no person has confirmed.',
  platformsNotMeasured: 'The bot can not say how hard a map with moving platforms is.',
  measureAgain: 'Measure again',

  wholeMap: 'The whole map',
  done: (short: string) => `Check map: ${short}.`,
  playFirst: 'Nobody has finished this map here yet. Play it from the spawn to the finish, and the run is kept.',
} as const;

/** Milliseconds between two looks at the clock while a check goes on. */
export const CLOCK_STEP = 1000;

export const HARDNESS_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const satisfies Record<Hardness, string>;
export const NOT_MEASURED = 'Not measured';
