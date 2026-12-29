import { DEFAULT_LEADERBOARD } from '../course-config/course-config.config';
import { LIMITS } from '../map-file/map-file.config';

/** The site that has a page for every map in the shared repository. Other repositories have no such site. */
export const MAP_SITE = { repository: DEFAULT_LEADERBOARD, address: 'https://cs-movement.unsurf.sh/maps' } as const;

/** The list of the maps with an open board, in the root of the repository, without its extension. */
export const LIST_FILE = 'maps';
export const LIST_VERSION = 1;
export const LIST_LIMITS = { file: 1024 * 1024, maps: 10_000 } as const;

/** What GitHub says about names: letters, digits and single hyphens. After an underscore comes the short name of a company. */
export const GITHUB_LOGIN = /^[a-z\d]+(?:-[a-z\d]+)*(?:_[a-z\d]+)?$/i;
export const GITHUB_LOGIN_LENGTH = 39;

export const NAME_TEXT = {
  noLogin: 'Type your name on GitHub.',
  login: `A name on GitHub has letters, digits and single hyphens, at most ${GITHUB_LOGIN_LENGTH} in all.`,
  loginDevice: 'Windows keeps this name for itself, so it can not be a folder for maps.',
  noName: 'Give the file a name.',
  name: `Use lower case letters, digits and hyphens, at most ${LIMITS.id}.`,
  nameTaken: 'This name is kept for something else. Take another one.',
} as const;
