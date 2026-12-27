import { parseArgs } from 'node:util';
import { MODES } from '../lib/room/room.config';
import type { Mode } from '../lib/room/room.types';
import { CLI_TEXT, EXIT, HIGHEST_PORT, TASKS } from './cli.config';
import type { Task } from './cli.config';

export type Wish =
  | { readonly do: 'help' | 'version' }
  | { readonly do: 'task'; readonly task: Task; readonly port?: number; readonly open: boolean }
  | {
      readonly do: 'make';
      readonly folder?: string;
      readonly mode?: Mode;
      readonly yes: boolean;
      readonly install: boolean;
      readonly spec?: string;
    };

/** Something the person at the terminal can put right. Shown as it is, without a stack. */
export class PlainError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode: number) {
    super(message);
    this.exitCode = exitCode;
  }
}

/** The command was typed in a way that means nothing. */
class WrongUse extends PlainError {
  constructor(message: string) {
    super(message, EXIT.usage);
  }
}

const MAKE_ONLY = ['mode', 'yes', 'package', 'no-install'] as const;
const TASK_ONLY = ['port', 'open'] as const;

export function modeOf(text: string): Mode | null {
  return MODES.find((mode, index) => mode === text.trim().toLowerCase() || `${index + 1}` === text.trim()) ?? null;
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
        mode: { type: 'string' },
        yes: { type: 'boolean', short: 'y' },
        'no-install': { type: 'boolean' },
        package: { type: 'string' },
        port: { type: 'string' },
        open: { type: 'boolean' },
      },
    });
  } catch (error) {
    throw new WrongUse(CLI_TEXT.option(error instanceof Error ? (error.message.split('. ')[0] ?? '') : String(error)));
  }
}

function portOf(text: string): number {
  const port = Number(text);
  if (!/^\d+$/.test(text) || port < 1 || port > HIGHEST_PORT) throw new WrongUse(CLI_TEXT.port(text));
  return port;
}

/** What someone wants, from what they typed after the command. */
export function readArguments(args: readonly string[]): Wish {
  const { values, positionals } = parse(args);
  if (values.help === true) return { do: 'help' };
  if (values.version === true) return { do: 'version' };
  const [first, ...more] = positionals;
  if (more.length > 0) throw new WrongUse(CLI_TEXT.tooMany);

  const task = TASKS.find((name) => name === first);
  const wrong = (task === undefined ? TASK_ONLY : MAKE_ONLY).find((name) => values[name] !== undefined);
  if (wrong !== undefined) throw new WrongUse(CLI_TEXT.notHere(wrong, task ?? 'making a project'));
  if (task !== undefined) {
    return { do: 'task', task, open: values.open ?? false, ...(values.port === undefined ? {} : { port: portOf(values.port) }) };
  }
  const mode = values.mode === undefined ? undefined : modeOf(values.mode);
  if (mode === null) throw new WrongUse(CLI_TEXT.mode(values.mode ?? ''));
  return {
    do: 'make',
    yes: values.yes ?? false,
    install: values['no-install'] !== true,
    ...(first === undefined ? {} : { folder: first }),
    ...(mode === undefined ? {} : { mode }),
    ...(values.package === undefined ? {} : { spec: values.package }),
  };
}
