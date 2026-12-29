/** In the way of every request to GitHub. */
export const REPOSITORY = '8liam/cs-movement-maps';
export const RAW = `https://raw.githubusercontent.com/${REPOSITORY}/main/`;
export const GITHUB = `https://github.com/${REPOSITORY}/`;
export const LOGIN = 'some-one';
export const PHONE = { width: 390, height: 844 } as const;
/** What browsers write into their console about a file that is not there. That is an answer here and no mistake. */
export const NOT_THERE = /Failed to load resource|Cross-Origin Request Blocked|access control checks/;
/** Enough blocks for a file that no address has room for. */
export const LARGE_MAP = '40';
