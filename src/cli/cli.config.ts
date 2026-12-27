import { LIMITS } from '../lib/map-file/map-file.config';
import { PLUGIN_NAME } from '../vite/vite.config';

export const COMMAND = PLUGIN_NAME;
/** Points a new project at another copy of this package, such as a packed file. For work on the package. */
export const PACKAGE_VARIABLE = 'CS_MOVEMENT_COURSE_PACKAGE';
export const PHYSICS_PACKAGE = '@unsurf/cs-movement';

export const TASKS = ['dev', 'build', 'preview'] as const;
export type Task = (typeof TASKS)[number];

export const DEFAULTS = { title: 'My map', mode: 'bhop', slug: 'my-map' } as const;

export const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn', 'bun'] as const;
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

/** Files that the system or git put into a folder by themselves. A folder with only these is empty. */
export const HARMLESS_FILES: readonly string[] = ['.git', '.DS_Store', 'Thumbs.db', 'desktop.ini'];

/** A package can not be called like something it depends on. */
export const TAKEN_NAMES: readonly string[] = [COMMAND, 'vite', 'node_modules'];
/** Goes behind a name that can not be used. */
export const NAME_SUFFIX = '-map';

export const EXIT = { ok: 0, failed: 1, usage: 2, stopped: 130 } as const;

export const HIGHEST_PORT = 65_535;

/** Vite reads its own settings from one of these, and then it is up to them to use the plugin. */
export const VITE_CONFIG_FILES = ['js', 'mjs', 'ts', 'cjs', 'mts', 'cts'].map((extension) => `vite.config.${extension}`);

export const HELP = `Makes a movement map for the browser.

  ${COMMAND} [folder]     make a new project

  --mode <mode>    bhop, surf or kz
  --yes            ask nothing
  --no-install     do not install the packages
  --package <spec> take cs-movement-course from another place, such as a .tgz file

In a project:

  ${COMMAND} dev        work on the maps       --port <number>, --open
  ${COMMAND} build      make the site in dist/
  ${COMMAND} preview    look at the built site  --port <number>, --open

  --help, --version
`;

export const CLI_TEXT = {
  askTitle: `What is your map called? (${DEFAULTS.title}) `,
  askMode: `Which kind of map? 1 bhop, 2 surf, 3 kz (${DEFAULTS.mode}) `,
  titleAgain: `That is too long. A name has at most ${LIMITS.title} characters.`,
  modeAgain: 'Type bhop, surf or kz, or its number.',
  mode: (value: string) => `"${value}" is no kind of map. Use --mode bhop, --mode surf or --mode kz.`,
  port: (value: string) => `"${value}" is no port. Use a number from 1 to ${HIGHEST_PORT}.`,
  tooMany: 'That is more than one folder. Put quotes around a name with spaces.',
  notHere: (option: string, task: string) => `--${option} does not go with ${task}.`,
  option: (message: string) => `${message}\nSee ${COMMAND} --help.`,
  notEmpty: (folder: string) => `The folder ${folder} is not empty, so nothing was written. Use another name or an empty folder.`,
  isFile: (folder: string) => `${folder} is a file, so nothing was written. Use another name.`,
  noWrite: (folder: string, code: string) => `The project could not be written to ${folder} (${code}).`,
  stopped: '\nStopped. Nothing was made.',
  made: (title: string, folder: string) => `\nMade "${title}" in ${folder}\n`,
  installing: (manager: string) => `Installing with ${manager}...\n`,
  installFailed: (manager: string) => `\nThe project is there, but ${manager} could not install its packages. The reason is above.\n`,
  next: 'Type this next:\n',
  noProject: (task: string) => `There is no project here. Go into the folder of your project first, then type ${COMMAND} ${task}.`,
  noBuild: `There is no built site yet. Type ${COMMAND} build first.`,
  editor: 'The editor is at the address below. Ctrl+C stops it.',
  physics: (asked: string, used: string, install: string) =>
    `package.json has ${PHYSICS_PACKAGE} ${asked}, but this version of ${COMMAND} plays with ${used}. To put that right, type:\n  ${install}`,
  failed: (task: string, reason: string) => `${task} did not work. ${reason}`,
} as const;
