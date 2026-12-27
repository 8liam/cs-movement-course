import { MAPS_ENDPOINT } from '../lib/map-store/map-store.config';
import { MAPS_FOLDER } from '../lib/map-folder/map-folder.config';

export const PLUGIN_NAME = 'cs-movement-course';
export const INDEX_FILE = 'index.html';
/** The script of the page. The plugin writes it, there is no such file. */
export const PAGE_SCRIPT = '/@cs-movement-course/page.js';
/** One module for each map in a build, so that each is a file of its own. */
export const MAP_MODULE = '/@cs-movement-course/maps/';

export const GAME_MODULE = 'cs-movement-course/page';
export const WORKSHOP_MODULE = 'cs-movement-course/workshop';
/**
 * The seam to the editor, and the only place that names it. Once the package has the entry
 * `cs-movement-course/editor`, put that here and delete `src/workshop/editor-stub.ts` and its entry.
 */
export const EDITOR_MODULE = 'cs-movement-course/editor-stub';

/** Changes that come together are looked at once. */
export const SETTLE_TIME = 50;
/** In kB. The game with its renderer is one file and larger than what Vite warns about. */
export const CHUNK_WARNING = 1000;
export const TOKEN_BYTES = 32;

/** Names for this computer that no one else can point at theirs. */
export const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

export const ENDPOINT_TEXT = {
  peer: 'Maps can only be read and saved from the computer the project is on.',
  host: 'This address may not save maps. Open the page at localhost, or add the name to server.allowedHosts in vite.config.ts. Allowing all names is not enough for saving.',
  origin: 'Another site asked for this, so it was refused.',
  token: 'The development server was started again since this page was opened. Load the page again.',
  method: `Only POST works at ${MAPS_ENDPOINT}.`,
  type: 'Only JSON works here.',
  request: 'The server did not understand what the page asked for. Load the page again.',
  disk: (code: string) => `The disk said no (${code}). Look at whether the folder ${MAPS_FOLDER} can be written to and has room.`,
} as const;

export const PLUGIN_TEXT = {
  noMaps: `There is no map in ${MAPS_FOLDER}/ that can be played. Start "dev" to make one.`,
  problem: 'cannot be used:',
  warning: 'has something worth a look:',
  fixed: 'All maps can be used again.',
  stop: 'The site was not built. Put this right first:',
} as const;
