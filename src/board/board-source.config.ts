/** Sends files of a public repository to any page, and lets caches keep them for five minutes. */
export const RAW_ADDRESS = 'https://raw.githubusercontent.com';
export const SITE_ADDRESS = 'https://github.com';

/** In `.github/ISSUE_TEMPLATE/` of the board repository. */
export const FORM_FILE = 'run.yml';
export const FORM_TITLE = 'Run on ';

export const SOURCE_TIMEOUT_MS = 10_000;
/** As long as GitHub's own caches keep a file. Asking earlier gives the same answer. */
export const SOURCE_KEEP_MS = 300_000;
