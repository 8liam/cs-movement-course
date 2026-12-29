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
/** On a Linux without a graphics card, Firefox has no WebGL unless it is told to draw with the processor. It needs a screen as well, and `xvfb-run` pretends one. */
export const FIREFOX_PREFERENCES = { 'webgl.force-enabled': true };

/** A folder of the Playwright cache, like firefox-1586. */
export const REVISION = /^(?<name>[a-z_]+)-(?<revision>\d+)$/;

/** How much of an answer is shown, when it is not the same everywhere. */
export const SHOWN_LENGTH = 80;
/** A browser that can not show an empty page in this time (in milliseconds) hangs. It is started again, this many times in all. */
export const FIRST_PAGE = { timeout: 10_000, tries: 4 } as const;
