#!/usr/bin/env node
import { argv, cwd, env, exit, stdin, stdout } from 'node:process';
import { PlainError, readArguments } from './arguments';
import type { Wish } from './arguments';
import { CHECK_TASK, CLI_TEXT, EXIT, HELP, PACKAGE_VARIABLE } from './cli.config';
import { makeProject } from './make-project';
import { OWN } from './own-package';
import { managerOf } from './package-manager';
import { openQuestions } from './questions';
import { runTask } from './run-task';

const say = (text: string): void => console.log(text);
const manager = managerOf(env['npm_config_user_agent']);

async function carryOut(wish: Wish): Promise<void> {
  switch (wish.do) {
    case 'help':
      say(HELP);
      return;
    case 'version':
      say(OWN.version);
      return;
    case 'task':
      await runTask(wish, { root: cwd(), manager, say });
      return;
    case 'check': {
      // Only now, because everything else can do without the search.
      const { runCheck } = await import('./run-check');
      process.exitCode = await runCheck(wish, { root: cwd(), say });
      return;
    }
    case 'make': {
      const mayAsk = !wish.yes && stdin.isTTY && stdout.isTTY && (wish.folder === undefined || wish.mode === undefined);
      const questions = mayAsk ? openQuestions(stdin, stdout) : null;
      const spec = wish.spec ?? env[PACKAGE_VARIABLE];
      try {
        process.exitCode = await makeProject({ ...wish, ...(spec === undefined ? {} : { spec }) }, { cwd: cwd(), manager, questions, say });
      } finally {
        questions?.close();
      }
    }
  }
}

function nameOf(wish: Wish): string {
  if (wish.do === 'task') return wish.task;
  return wish.do === 'check' ? CHECK_TASK : 'Making the project';
}

let wish: Wish | null = null;
try {
  wish = readArguments(argv.slice(2));
  await carryOut(wish);
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  const isPlain = error instanceof PlainError;
  console.error(isPlain || wish === null ? reason : CLI_TEXT.failed(nameOf(wish), reason));
  // Vite may have left something open, and nothing is waited for any more.
  exit(isPlain ? error.exitCode : EXIT.failed);
}
