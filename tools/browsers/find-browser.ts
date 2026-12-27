import { existsSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { BrowserType } from 'playwright-core';
import { REVISION } from './browsers.config.ts';

/**
 * The newest one in the Playwright cache, for when the revision this version of Playwright asks for is not
 * there. Null when there is none.
 */
export function newestCached(browser: BrowserType): string | null {
  const wanted = browser.executablePath();
  const parts = wanted.split(sep);
  const at = parts.findIndex((part) => REVISION.test(part));
  const name = REVISION.exec(parts[at] ?? '')?.groups?.['name'];
  const cache = parts.slice(0, at).join(sep);
  if (name === undefined || !existsSync(cache)) return null;
  const inside = relative(join(cache, parts[at] ?? ''), wanted);
  const [newest] = readdirSync(cache)
    .flatMap((folder) => {
      const groups = REVISION.exec(folder)?.groups;
      const file = join(cache, folder, inside);
      return groups?.['name'] === name && existsSync(file) ? [{ file, revision: Number(groups['revision']) }] : [];
    })
    .toSorted((a, b) => b.revision - a.revision);
  return newest?.file ?? null;
}
