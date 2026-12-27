import { parseArgs } from 'node:util';
import { BROWSERS, BROWSERS_FLAG } from './browsers.config.ts';
import type { BrowserName } from './browsers.types.ts';

function isBrowser(name: string): name is BrowserName {
  return BROWSERS.some((browser) => browser === name);
}

/** The browsers someone asks for with `--browsers chromium,firefox`, or all of them. */
export function wantedBrowsers(args: readonly string[]): readonly BrowserName[] {
  const { values } = parseArgs({ args: [...args], options: { [BROWSERS_FLAG]: { type: 'string' } } });
  const text = values[BROWSERS_FLAG];
  if (text === undefined) return BROWSERS;
  const names = text.split(',').map((name) => name.trim());
  const known = names.filter(isBrowser);
  if (known.length < names.length) {
    throw new Error(`--${BROWSERS_FLAG} takes ${BROWSERS.join(', ')}, with commas between them. It was "${names.join(',')}".`);
  }
  return [...new Set(known)];
}
