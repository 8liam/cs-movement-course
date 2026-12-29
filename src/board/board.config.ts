import type { JudgeProblem, ReplayProblem } from '../lib/replay/replay.config';
import { BOARD_LIMITS } from './board-file.config';

export const RESULT_VERSION = 1;

/** The labels of the two fields, as the form of the board repository writes them into an issue. */
export const FORM_FIELDS = { map: '### Map', run: '### Run' } as const;

/** Why a run gets no place, apart from what `decodeReplay` and `judgeRun` say. */
const OWN_REFUSALS = {
  'too-big': `This is too big for a run. A run here has at most ${BOARD_LIMITS.run} characters and ${BOARD_LIMITS.ticks} ticks.`,
  'no-form': 'This is not a run. Use the button "Submit" in the game, paste the run into the form, and change nothing in it.',
  'no-map': 'There is no map with this name here.',
  'no-board': 'The board of this map takes no runs at the moment. It is made a few minutes after a map arrives.',
  'too-many': `You have ${BOARD_LIMITS.storedPerDay} new runs on the boards today. Come back tomorrow (UTC).`,
  'same-run': 'This run is on the board already.',
  'taken-away': 'A maintainer took this run off the board.',
  slower: 'You have a run on this board that is as fast or faster.',
  failed: 'The check did not come to an end. That may not be the fault of your run. This issue stays open until a maintainer has looked at it.',
} as const;

const REPLAY_REFUSALS = {
  broken: 'The run is damaged and can not be read. Copy it from the game again, and paste all of it.',
  'too-long': 'This run is too long for a board.',
  'newer-version': 'This run was made by a newer version of the game than the one that checks runs here.',
  'other-map': 'This run belongs to another map, or to another version of this one or of the game.',
  'other-physics': 'This run was made with another version of the physics than the one that checks runs here.',
} as const satisfies Record<Exclude<ReplayProblem, 'too-big'>, string>;

const JUDGE_REFUSALS = {
  'own-movement': 'This run was played with other movement settings than those of the map.',
  'other-ticks': 'This run was played at another tick rate than the map has. The newest version of the game plays every map at its own rate.',
  sensitivity: 'This run has a sensitivity that the game does not offer.',
  'no-clock': 'This map has no clock, so it has no board.',
  'no-checkpoints': 'This run uses checkpoints, and this map has none.',
  'two-commands': 'This run sets a checkpoint and teleports in the same tick. The game never does that.',
  'no-finish': 'The keys of this run do not lead to the finish.',
  'left-over': 'This run goes on after the finish.',
} as const satisfies Record<Exclude<JudgeProblem, keyof typeof REPLAY_REFUSALS>, string>;

/** Every sentence that a refused run can be answered with. Nothing from the issue is ever put into one. */
export const REFUSALS = { ...OWN_REFUSALS, ...REPLAY_REFUSALS, ...JUDGE_REFUSALS } as const;
export type Refusal = keyof typeof REFUSALS;

export const ANSWERS = {
  stored:
    'This run is on the board. The game shows it after about five minutes.\n\nIt was played again from its keys, and they lead to the finish. That does not prove that a person pressed them.',
  again: 'To try again, edit this issue or open a new one from the game.',
} as const;

/** Cells of the ground plan as the physics has them, and how many a solid may cover before it counts everywhere. */
export const CROWD_CELL = { size: 256, most: 64 } as const;

/** As many solids does a platform count for. */
export const PLATFORM_CROWD = 10;

export const CHANGE_LIMITS = {
  /** Solids in one place, see `crowdOf`. */
  crowd: 1000,
  /** Files in one pull request. */
  files: 20,
  /** Said about one file. A broken map can have thousands. */
  messages: 20,
  /** Characters of a name of a file in the log. */
  name: 120,
  /** Characters of one message in the log. */
  message: 600,
} as const;

/** A plain file in git. Others are links, programs and repositories in repositories. */
export const PLAIN_MODE = '100644';

export const CHANGE_TEXT = {
  tooMany: (count: number) => `This changes ${count} files. ${CHANGE_LIMITS.files} is the most in one pull request.`,
  nothing: 'This changes nothing.',
  noFolder: 'Your name on GitHub can not be the name of a folder on every computer, so there can be no maps from this account. Send them from another one.',
  notMap: (folder: string) =>
    `Only your own maps may be changed, in files like maps/${folder}/my-map.json. The name of the file is made of lower case letters, digits and hyphens. A maintainer can still merge this by hand.`,
  otherOwner: (folder: string) => `This is in the folder of somebody else. Your maps go into maps/${folder}/. A maintainer can still merge this by hand.`,
  otherAccount: (folder: string) => `maps/${folder}/ belongs to another account, which had this name before. A maintainer has to look at this.`,
  newName: (before: string, folder: string) => `Your maps are in maps/${before}/, from before you changed your name. A maintainer has to rename that folder to ${folder} first.`,
  noAccount: (folder: string) => `Nobody has written down yet which account maps/${folder}/ belongs to. The workflow "Boards" does that. A maintainer has to look at this.`,
  removed: 'This takes a map away or gives it another name. A maintainer has to do that by hand.',
  mode: 'This is not a plain file.',
  size: (bytes: number, most: number) => `The file has ${bytes} bytes, and a map can have ${most}.`,
  encoding: 'The file is not UTF-8 text.',
  noClock: 'The map needs a start and a finish. Without them there is no clock, and so no board.',
  crowd: (count: number, most: number) => `There are ${count} solids in one place, and ${most} is the most. A moving platform counts as ${PLATFORM_CROWD}. With more of them it takes too long to check a run.`,
  takenBoard: (id: string) => `This is the same map as ${id} was, down to the last number, and its board belongs to somebody else. A maintainer has to look at this.`,
  brokenBoard: 'The board of this map can not be read, so nobody can say whose it is. A maintainer has to look at it first.',
  lostBoard: 'Another board of this account can not be read, and the number of this version may depend on it. A maintainer has to take it back from the history first.',
  sameMap: (id: string) => `This is the same map as ${id}, down to the last number, so both would share a board.`,
  more: (count: number) => `And ${count} more.`,
  newMap: 'A new map.',
  newVersion: (version: number) => `This is version ${version} of the map, because it plays in another way now. It starts with an empty board.`,
  oldVersion: (runs: number) => `This is an older version of the map. Its board opens again, with ${runs === 1 ? '1 run' : `${runs} runs`}.`,
  leftBehind: (runs: number) => `${runs === 1 ? '1 run' : `${runs} runs`} on the version from before no longer ${runs === 1 ? 'counts' : 'count'}. The files stay.`,
  sameBoard: 'This map plays as before, so its version and its board stay.',
  good: 'These maps can be merged. Play them first: this check does not know whether a map is any good, or who made it.',
  bad: 'This can not be merged as it is.',
} as const;

/** For what lies in the wrong place in `maps/`. */
export const OWNER_TEXT = {
  place: 'Maps go into a folder with the name of their owner on GitHub, in lower case: maps/some-one/my-map.json.',
} as const;

export const SYNC_TEXT = {
  noAccount: (owner: string) => `GitHub knows no account ${owner}, so maps/${owner}/ belongs to nobody. Its owner can not change the maps by pull request.`,
  noClock: (id: string) => `${id} has no clock, so it gets no board.`,
  taken: (id: string, other: string) => `${id} is the same map as ${other} was, and that board belongs to somebody else. It gets no board until a maintainer writes the new name into it.`,
  copies: (ids: readonly string[], owner: string) => `${ids.join(' and ')} are the same map from different people. The board went to ${owner}. Look at who was first, and write that name into it.`,
  broken: (path: string) => `${path} can not be read. Take it back from the history.`,
  waits: (id: string, path: string) => `${id} gets its board when ${path} can be read again, because its number may depend on that.`,
  brokenRuns: (id: string) => `The runs of ${id} can not be read, so its board was left alone.`,
  shared: (id: string, other: string) => `${id} is the same map as ${other}, so they share a board.`,
} as const;
