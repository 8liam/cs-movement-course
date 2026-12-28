import { existsSync, statSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import paths, { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { Wish } from './arguments';
import { PlainError } from './arguments';
import { BROKEN_PATH, CLI_TEXT, DEFAULTS, EXIT, HARMLESS_FILES } from './cli.config';
import { placeOf, slugOf } from './names';
import type { Place } from './names';
import { OWN } from './own-package';
import { install, runText, startGit } from './package-manager';
import type { InstallResult, UsedManager } from './package-manager';
import { projectFiles } from './project-files';
import type { Questions } from './questions';

export interface Surroundings {
  readonly cwd: string;
  readonly manager: UsedManager;
  /** Null when nobody can answer, or wants to. */
  readonly questions: Questions | null;
  readonly say: (text: string) => void;
}

function isFolder(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

function codeOf(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : String(error);
}

/** Says no before anything is written. */
async function refuse(folder: string): Promise<void> {
  if (BROKEN_PATH.test(folder)) throw new PlainError(CLI_TEXT.brokenPath(folder), EXIT.failed);
  if (!existsSync(folder)) return;
  if (!isFolder(folder)) throw new PlainError(CLI_TEXT.isFile(folder), EXIT.failed);
  const files = await readdir(folder);
  if (files.some((name) => !HARMLESS_FILES.includes(name))) throw new PlainError(CLI_TEXT.notEmpty(folder), EXIT.failed);
}

/** A file is found from the new project only by its whole path. */
function specOf(spec: string | undefined, cwd: string): string {
  if (spec === undefined || spec === '') return OWN.version;
  const path = resolve(cwd, spec.replace(/^file:/, ''));
  return existsSync(path) ? `file:${path.replaceAll('\\', '/')}` : spec;
}

/** How to get to the folder from here, for a person to type. */
function cdText(cwd: string, folder: string): string | null {
  const path = relative(cwd, folder);
  if (path === '') return null;
  const short = path.startsWith('..') || isAbsolute(path) ? folder : path;
  if (/^[\w./\\:~-]+$/.test(short)) return `cd ${short}`;
  // Between single quotes a shell reads everything as it is. Windows has only double ones, and no path with one in it.
  return process.platform === 'win32' ? `cd "${short}"` : `cd '${short.replaceAll("'", String.raw`'\''`)}'`;
}

/** Makes a project and gives back the exit code. */
export async function makeProject(wish: Extract<Wish, { do: 'make' }>, { cwd, manager, questions, say }: Surroundings): Promise<number> {
  const place = (typed: string): Place => placeOf(typed, cwd, paths, existsSync);
  let target: Place;
  if (wish.folder !== undefined) target = place(wish.folder);
  else {
    const title = questions === null ? DEFAULTS.title : await questions.title();
    target = { folder: join(cwd, slugOf(title)), title };
  }
  const { folder } = target;
  await refuse(folder);
  const mode = wish.mode ?? (questions === null ? DEFAULTS.mode : await questions.mode());
  questions?.close();

  const files = projectFiles({ slug: slugOf(basename(folder)), title: target.title, mode, manager, spec: specOf(wish.spec, cwd) });
  try {
    for (const [name, text] of files) {
      const path = join(folder, name);
      await mkdir(dirname(path), { recursive: true });
      // Never over a file that appeared since the look at the folder.
      await writeFile(path, text, { flag: 'wx' });
    }
  } catch (error) {
    throw new PlainError(CLI_TEXT.noWrite(folder, codeOf(error)), EXIT.failed);
  }
  startGit(folder);
  say(CLI_TEXT.made(target.title, folder));

  let result: InstallResult | null = null;
  if (wish.install) {
    say(CLI_TEXT.installing(manager.name));
    result = await install(manager.name, folder);
    if (result === 'failed') say(CLI_TEXT.installFailed(manager.name));
    if (result === 'stopped') say(CLI_TEXT.installStopped);
  }
  const steps = [cdText(cwd, folder), result === 'installed' ? null : `${manager.name} install`, runText(manager.name, 'dev')];
  say(CLI_TEXT.next);
  for (const step of steps) if (step !== null) say(`  ${step}`);
  say('');
  if (result === 'stopped') return EXIT.stopped;
  return result === 'failed' ? EXIT.failed : EXIT.ok;
}
