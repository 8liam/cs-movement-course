import { createInterface } from 'node:readline/promises';
import { LIMITS } from '../lib/map-file/map-file.config';
import type { Mode } from '../lib/room/room.types';
import { PlainError, modeOf } from './arguments';
import { CLI_TEXT, DEFAULTS, EXIT } from './cli.config';

export interface Questions {
  title(): Promise<string>;
  mode(): Promise<Mode>;
  close(): void;
}

/** Asks in the terminal. Ctrl+C and the end of the input stop the whole command. */
export function openQuestions(input: NodeJS.ReadableStream, output: NodeJS.WritableStream): Questions {
  const lines = createInterface({ input, output });
  const stopped = new Promise<never>((_resolve, reject) => {
    lines.once('close', () => reject(new PlainError(CLI_TEXT.stopped, EXIT.stopped)));
  });
  // It also closes when all is answered, and then nobody waits for this.
  stopped.catch(() => undefined);
  lines.on('SIGINT', () => lines.close());
  const ask = async (question: string): Promise<string> => (await Promise.race([lines.question(question), stopped])).trim();

  return {
    title: async () => {
      for (;;) {
        const title = (await ask(CLI_TEXT.askTitle)) || DEFAULTS.title;
        if (title.length <= LIMITS.title) return title;
        output.write(`${CLI_TEXT.titleAgain}\n`);
      }
    },
    mode: async () => {
      for (;;) {
        const answer = await ask(CLI_TEXT.askMode);
        const mode = answer === '' ? DEFAULTS.mode : modeOf(answer);
        if (mode !== null) return mode;
        output.write(`${CLI_TEXT.modeAgain}\n`);
      }
    },
    close: () => lines.close(),
  };
}
