import { REPLAY_LIMITS } from '../lib/replay/replay.config';

/** The version of the files in a board repository. */
export const BOARD_VERSION = 1;

/** Folders of a board repository. The maps are in `maps/`, as in every project. */
export const BOARDS_FOLDER = 'boards';
export const RUNS_FOLDER = 'runs';
export const PEOPLE_FOLDER = 'people';
export const OWNERS_FOLDER = 'owners';
/** Beside the lists of a board. */
export const REMOVED_FILE = 'removed.json';
export const FILE_EXTENSION = '.json';
/** The branch that the boards are read from and written to. */
export const BOARD_BRANCH = 'main';

/** Every tick rate has boards of its own, and so do runs with and without teleports. */
export const LIST_IDS = ['64', '128', '64-teleports', '128-teleports', '66', '100', '66-teleports', '100-teleports'] as const;
/** In every board file, with or without runs. The others came later and are only there with runs, so that old files stay as they are. */
export const FIRST_LIST_IDS = ['64', '128', '64-teleports', '128-teleports'] as const satisfies readonly (typeof LIST_IDS)[number][];

/** The most characters that GitHub takes in the body of an issue. */
export const ISSUE_BODY_LIMIT = 65_536;
/** What the form writes around a run, with room to spare. */
const FORM_ROOM = 536;

export const BOARD_LIMITS = {
  /** Characters of a run as text, so that it fits into an issue. */
  run: ISSUE_BODY_LIMIT - FORM_ROOM,
  /** Runs shown in one list. The others stay in their files and are counted. */
  shown: 100,
  /** Bytes of a file with a board, and of one with a run. */
  boardFile: 256 * 1024,
  runFile: 128 * 1024,
  /** Bytes of the event that GitHub hands to a workflow, and of the result between two jobs. */
  eventFile: 1024 * 1024,
  resultFile: 128 * 1024,
  /** Ticks of a run: 30 minutes at 128, an hour at 64. */
  ticks: REPLAY_LIMITS.ticks,
  /** Runs of one person that are stored in a day, over all maps. */
  storedPerDay: 20,
  login: 60,
  version: REPLAY_LIMITS.version,
  note: 400,
} as const;

/** Letters, digits and hyphens, and an underscore for accounts that a company manages. */
export const LOGIN_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
/** The name of a commit, in full. */
export const COMMIT_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
export const HASH_PATTERN = /^[0-9a-f]{64}$/;
export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** What `encodeReplay` writes. */
export const RUN_PATTERN = /^[\w-]+$/;

/** Stands in every board file. */
export const BOARD_NOTE =
  'Every run here was played again from its keys, and they lead to the finish in this time. That does not prove that a person pressed them.';
