import { spawn, spawnSync } from 'node:child_process';
import { PACKAGE_MANAGERS } from './cli.config';
import type { PackageManager } from './cli.config';

export interface UsedManager {
  readonly name: PackageManager;
  /** 0 when it did not say. */
  readonly major: number;
}

const AGENT = /^(?<name>[a-z]+)\/(?<major>\d+)?/;

/** Each package manager says who it is to the commands it starts, like `pnpm/10.1.0 npm/? node/v24.1.0`. */
export function managerOf(agent: string | undefined): UsedManager {
  const { name, major } = AGENT.exec(agent ?? '')?.groups ?? {};
  const known = PACKAGE_MANAGERS.find((manager) => manager === name);
  return known === undefined ? { name: 'npm', major: 0 } : { name: known, major: Number(major ?? 0) };
}

/** What to type to run a script of a project. */
export function runText(manager: PackageManager, script: string): string {
  return manager === 'npm' || manager === 'bun' ? `${manager} run ${script}` : `${manager} ${script}`;
}

/** What to type to set one package to one exact version. */
export function addText(manager: PackageManager, spec: string): string {
  return manager === 'npm' ? `npm install --save-exact ${spec}` : `${manager} add --exact ${spec}`;
}

export type InstallResult = 'installed' | 'failed' | 'stopped';

/** What it says goes straight to the terminal. */
export function install(manager: PackageManager, folder: string): Promise<InstallResult> {
  return new Promise((resolve) => {
    let isStopped = false;
    // Ctrl+C goes to everything in the terminal. This one stays, to say what is there and what is not.
    const onStop = (): void => {
      isStopped = true;
    };
    process.on('SIGINT', onStop);
    const end = (result: InstallResult): void => {
      process.off('SIGINT', onStop);
      resolve(isStopped ? 'stopped' : result);
    };
    // On Windows they are .cmd files, which only a shell can start. Nothing that was typed is in the command.
    const child = spawn(`${manager} install`, { cwd: folder, stdio: 'inherit', shell: true });
    child.once('error', () => end('failed'));
    child.once('exit', (code) => end(code === 0 ? 'installed' : 'failed'));
  });
}

/** Makes a git repository, unless there is one around the folder already. Without git nothing happens. */
export function startGit(folder: string): void {
  const git = (...args: string[]): boolean => spawnSync('git', args, { cwd: folder, stdio: 'ignore' }).status === 0;
  if (!git('rev-parse', '--is-inside-work-tree')) git('init');
}
