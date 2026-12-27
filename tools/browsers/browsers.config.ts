export const BROWSERS = ['chromium', 'firefox', 'webkit'] as const;
export const REFERENCE = 'node';
/** Names the browsers to run, with commas between them. All of them when it is left out. */
export const BROWSERS_FLAG = 'browsers';

/** The page gets everything it checks as one script. */
export const ENTRY = 'tools/browsers/page.ts';
export const BUNDLE_NAME = 'courseBrowserChecks';

/** A check that takes longer has hung. */
export const CHECK_TIMEOUT = 60_000;
export const LAUNCH_TIMEOUT = 30_000;

/** A folder of the Playwright cache, like firefox-1586. */
export const REVISION = /^(?<name>[a-z_]+)-(?<revision>\d+)$/;

/** How much of an answer is shown, when it is not the same everywhere. */
export const SHOWN_LENGTH = 80;
