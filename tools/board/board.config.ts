/** The repository that the site is told to use. Nothing is ever asked of the real GitHub. */
export const REPOSITORY = 'someone/their-maps';
export const SITE = 'http://localhost';
export const RAW = 'https://raw.githubusercontent.com';
export const GITHUB = 'https://github.com';

/** The map in the board repository, and the name that the same map has on the site. The hash is what counts. */
export const BOARD_MAP = '8liam/first-hops';
export const SITE_MAP = 'my-hops';

/**
 * People who are on the board: ticks before their first step, and on which list they are. All of them wait a
 * little: a step in the very first tick can cost a tick, and then the order would be another one.
 */
export const PEOPLE = [
  { id: 101, login: 'first-one', wait: 5, tickRate: 128 },
  { id: 102, login: 'second_one', wait: 40, tickRate: 128 },
  { id: 103, login: 'slow-ticks', wait: 5, tickRate: 64 },
] as const;
/** Who plays in the browser. */
export const PLAYER = { id: 104, login: 'the-player' } as const;
export const DAY = '2026-12-27';

/** A graphics card where there is one. */
export const BROWSER_ARGS = ['--enable-gpu', '--ignore-gpu-blocklist'];
/** Has a real mouse to lock, which the small headless one has not. */
export const CHANNEL = 'chromium';
export const VIEW = { width: 1280, height: 860 } as const;
export const PAGE_TIMEOUT = 15_000;
/** Milliseconds from the first step to Space, one for each try. The floor ends about there. */
export const JUMP_AFTER = [900, 850, 950, 800, 1000, 875, 925, 825] as const;
/** Milliseconds in the air before braking, and until the picture. */
export const GHOST_AHEAD = 200;
export const RUN_TIMEOUT = 9000;
/** Where the pictures go, unless another folder is named on the command line. */
export const SHOTS_FOLDER = 'course-board-tour';
