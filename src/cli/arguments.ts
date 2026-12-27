import { parseArgs } from 'node:util';
import { MODES } from '../lib/room/room.config';
import type { Mode } from '../lib/room/room.types';
import { CHECK_DEFAULTS, CHECK_RANGES, CHECK_TASK, CLI_TEXT, EXIT, HIGHEST_PORT, TASKS, TICK_RATES } from './cli.config';
import type { Task } from './cli.config';

export type Wish =
  | { readonly do: 'help' | 'version' }
  | { readonly do: 'task'; readonly task: Task; readonly port?: number; readonly open: boolean }
  | {
      readonly do: 'check';
      /** The id of a map. Without it all of them. */
      readonly map?: string;
      readonly tickRate: (typeof TICK_RATES)[number];
      readonly seed: number;
      readonly patience: number;
      readonly threads?: number;
      readonly measures: boolean;
      readonly save: boolean;
    }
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
const CHECK_ONLY = ['ticks', 'seed', 'patience', 'threads', 'hard', 'save'] as const;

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
        ticks: { type: 'string' },
        seed: { type: 'string' },
        patience: { type: 'string' },
        threads: { type: 'string' },
        hard: { type: 'boolean' },
        save: { type: 'boolean' },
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

type Values = ReturnType<typeof parse>['values'];

function numberOf(option: keyof typeof CHECK_RANGES, text: string): number {
  const range = CHECK_RANGES[option];
  const value = Number(text);
  if (!/^\d+$/.test(text) || value < range[0] || value > range[1]) throw new WrongUse(CLI_TEXT.number(option, text, range));
  return value;
}

function checkOf(map: string | undefined, { ticks = String(CHECK_DEFAULTS.ticks), seed, patience, threads, hard = false, save = false }: Values): Wish {
  const tickRate = TICK_RATES.find((rate) => String(rate) === ticks);
  if (tickRate === undefined) throw new WrongUse(CLI_TEXT.ticks(ticks));
  return {
    do: 'check',
    tickRate,
    seed: seed === undefined ? CHECK_DEFAULTS.seed : numberOf('seed', seed),
    patience: patience === undefined ? CHECK_DEFAULTS.patience : numberOf('patience', patience),
    measures: hard,
    save,
    ...(map === undefined ? {} : { map }),
    ...(threads === undefined ? {} : { threads: numberOf('threads', threads) }),
  };
}

/** Options that belong to something else than what was asked for. */
function refuseOthers(values: Values, own: readonly string[], what: string): void {
  const wrong = [...MAKE_ONLY, ...TASK_ONLY, ...CHECK_ONLY].find((name) => values[name] !== undefined && !own.includes(name));
  if (wrong !== undefined) throw new WrongUse(CLI_TEXT.notHere(wrong, what));
}

/** What someone wants, from what they typed after the command. */
export function readArguments(args: readonly string[]): Wish {
  const { values, positionals } = parse(args);
  if (values.help === true) return { do: 'help' };
  if (values.version === true) return { do: 'version' };
  const [first, ...more] = positionals;
  if (first === CHECK_TASK) {
    const [map, ...others] = more;
    if (others.length > 0) throw new WrongUse(CLI_TEXT.tooManyMaps);
    refuseOthers(values, CHECK_ONLY, CHECK_TASK);
    return checkOf(map, values);
  }
  if (more.length > 0) throw new WrongUse(CLI_TEXT.tooMany);

  const task = TASKS.find((name) => name === first);
  refuseOthers(values, task === undefined ? MAKE_ONLY : TASK_ONLY, task ?? 'making a project');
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
