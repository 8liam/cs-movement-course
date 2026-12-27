import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const THREAD = { thread: resolve(import.meta.dirname, '../../check/node-thread.ts') } as const;

export interface CheckBundle {
  /** Give it to `createNodeChecker`. */
  readonly thread: URL;
  /** Where another one of the files is. */
  readonly urlOf: (name: string) => URL;
  readonly remove: () => Promise<void>;
}

/** A thread can not run TypeScript with the imports that this package has, so it is built for the test, and `more` files with it. */
export async function bundleCheck(more: Readonly<Record<string, string>> = {}): Promise<CheckBundle> {
  const folder = await mkdtemp(join(tmpdir(), 'course-check-'));
  await build({
    configFile: false,
    logLevel: 'error',
    ssr: { noExternal: true },
    build: { ssr: true, outDir: folder, minify: false, target: 'es2023', rollupOptions: { input: { ...THREAD, ...more }, output: { entryFileNames: '[name].mjs' } } },
  });
  const urlOf = (name: string): URL => pathToFileURL(join(folder, `${name}.mjs`));
  return { thread: urlOf('thread'), urlOf, remove: () => rm(folder, { recursive: true, force: true }) };
}
