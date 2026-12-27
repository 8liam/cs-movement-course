export const MANAGERS = ['npm', 'pnpm'] as const;
/** Without this one the script fails. The others are tried when they are installed. */
export const NEEDED_MANAGER = 'npm';

/** Software drawing, so that it works on a computer without a graphics card. */
export const BROWSER_ARGS = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];

/** Milliseconds for one command, and for something to show on a page. */
export const COMMAND_TIMEOUT = 120_000;
export const PAGE_TIMEOUT = 30_000;

/** The address in what a server prints. */
export const ADDRESS = /http:\/\/(?:localhost|127\.0\.0\.1):\d+/;

/** Texts of the editor and of saving. The package has them, and a build may not. */
export const EDITING_TRACES = ['/__cs-movement-course/maps', 'x-cs-movement-course-token', 'cs-movement-course:map', 'cs-movement-workshop', 'cs-movement-editor', 'startEditor', 'check-worker'];

/** Each package manager gets its own ports, because they are tried at the same time. */
export const FIRST_PORT = 4710;
export const PORTS_EACH = 10;

/** Where a site looks for its leaderboard. */
export const BOARD_ADDRESSES = 'https://raw.githubusercontent.com/**';
/** The id of a copy of the map "Saved in the browser". */
export const COPY_ID = 'saved-in-the-browser-copy';

/** Maps for beginners. The check has to find a run through each in seconds, or on a busy computer within its patience. */
export const CHECKED_MAPS = ['bhop', 'kz', 'surf'] as const;
export const CHECK_PATIENCE = '60';
export const CHECK_THREADS = '4';
/** The script that the plugin writes for the page. */
export const PAGE_SCRIPT = '/@cs-movement-course/page.js';
/** How it names the editor, once Vite has prepared that. */
export const EDITOR_IMPORT = /"([^"]*cs-movement-course_editor[^"]*)"/;
