/** The board of the site that is opened. No such repository is ever asked. */
export const REPOSITORY = 'cs-movement/boards-of-the-tour';
export const RAW = 'https://raw.githubusercontent.com';
export const SITE = 'https://viewer.test';
export const SITE_TITLE = 'Phone tour';
export const DAY = '2026-12-27';

/** Maps of `fixtures/maps` and their runs. */
export const RUN_MAPS = ['surf-canal', 'kz-wells', 'bhop'] as const;
/** On the board, and nobody has finished it. */
export const QUIET_MAP = 'surf';
/** Has a run with a teleport and one without. */
export const STEPS_MAP = 'first-steps';
export const HOLDER = { id: 201, login: 'record-holder' } as const;
export const STEPS_PEOPLE = [
  { id: 202, login: 'pro-one', isPro: true },
  { id: 203, login: 'tp-one', isPro: false },
] as const;

export const PHONE = { width: 390, height: 844 } as const;
export const SMALL_PHONE = { width: 320, height: 568 } as const;
export const PHONE_ON_ITS_SIDE = { width: 844, height: 390 } as const;
export const DENSITY = 3;
/** The least that a thumb hits, in CSS pixels. */
export const LEAST_TARGET = 44;
export const PAGE_TIMEOUT = 20_000;
export const BROWSER_ARGS = ['--enable-gpu', '--ignore-gpu-blocklist'];
/** Where the pictures go, unless another folder is named on the command line. */
export const SHOTS_FOLDER = 'course-viewer-tour';
