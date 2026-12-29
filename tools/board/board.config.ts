/** The repository that the site is told to use. Nothing is ever asked of the real GitHub. */
export const REPOSITORY = 'someone/their-maps';
export const SITE = 'http://localhost';
export const RAW = 'https://raw.githubusercontent.com';
export const GITHUB = 'https://github.com';

/** The map in the board repository, and the name that the same map has on the site. The hash is what counts. */
export const BOARD_MAP = '8liam/first-hops';
export const SITE_MAP = 'my-hops';
/** A small map with checkpoints beside it, with one run on each of its lists. */
export const KZ_BOARD_MAP = '8liam/first-steps';
export const KZ_SITE_MAP = 'my-steps';
export const KZ_PEOPLE = [
  { id: 111, login: 'pro-one', isPro: true },
  { id: 112, login: 'tp-one', isPro: false },
] as const;
/** The first map again with a stage on its block, and one run on its board. */
export const STAGE_BOARD_MAP = '8liam/first-stages';
export const STAGE_SITE_MAP = 'my-stages';
export const STAGE_PERSON = { id: 121, login: 'stage-one' } as const;

/**
 * People who are on the board: ticks before their first step, and on the first block. All of them wait a little: a
 * step in the very first tick can cost a tick, and then the order would be another one.
 */
export const PEOPLE = [
  { id: 101, login: 'first-one', wait: 5, rest: 0 },
  { id: 102, login: 'second_one', wait: 40, rest: 0 },
  { id: 103, login: 'slow-one', wait: 5, rest: 10 },
] as const;
/** Who plays in the browser. */
export const PLAYER = { id: 104, login: 'the-player' } as const;
/** Has a run that is too long for an address, with so many ticks before the first step. */
export const LONG_PLAYER = { id: 105, login: 'long-player' } as const;
export const LONG_WAIT = 6000;
export const DAY = '2026-12-27';

/** A graphics card where there is one. */
export const BROWSER_ARGS = ['--enable-gpu', '--ignore-gpu-blocklist'];
/** Has a real mouse to lock, which the small headless one has not. */
export const CHANNEL = 'chromium';
export const VIEW = { width: 1280, height: 860 } as const;
export const PAGE_TIMEOUT = 15_000;
/** Milliseconds from the first step to Space, one for each try. The floor ends about there. */
export const JUMP_AFTER = [900, 850, 950, 800, 1000, 875, 925, 825] as const;
/** Milliseconds for the small map with checkpoints: in the first jump, until the player stands, and before the second jump. */
export const STEP_TIMES = { jump: 480, stand: 400, beforeSecond: [260, 300, 220, 340] } as const;
/** Longer than the page waits before it asks for the board again. */
export const POLL_TIME = '01:01';
/** Milliseconds in the air before braking, and until the picture. */
export const GHOST_AHEAD = 200;
export const RUN_TIMEOUT = 9000;
/** Where the pictures go, unless another folder is named on the command line. */
export const SHOTS_FOLDER = 'course-board-tour';
