import { setTimeout } from 'node:timers/promises';
import type { Browser, BrowserType } from 'playwright-core';
import { FIREFOX_PREFERENCES, FIRST_PAGE, LAUNCH_TIMEOUT } from './browsers.config.ts';
import { newestCached } from './find-browser.ts';

async function start(type: BrowserType, args: readonly string[], channel: string | undefined): Promise<Browser> {
  const options = { timeout: LAUNCH_TIMEOUT, args: [...args], ...(type.name() === 'firefox' && { firefoxUserPrefs: FIREFOX_PREFERENCES }) };
  try {
    return await type.launch(channel === undefined ? options : { ...options, channel });
  } catch (error) {
    const executablePath = newestCached(type);
    if (executablePath === null) throw error;
    return type.launch({ ...options, executablePath });
  }
}

/** Some of them start and then never open a page, WebKit on macOS above all. Closing such a one can hang as well. */
async function showsPages(browser: Browser): Promise<boolean> {
  const limit = new AbortController();
  const tried = (async () => {
    const page = await browser.newPage();
    await page.evaluate('document.title');
    await page.close();
    return true;
  })();
  const late = setTimeout(FIRST_PAGE.timeout, false, { signal: limit.signal });
  tried.catch(() => {});
  late.catch(() => {});
  try {
    return await Promise.race([tried, late]);
  } finally {
    limit.abort();
  }
}

/**
 * The one this version of Playwright wants, or else the newest one that is there. `channel` picks another build of it.
 * One that hangs on its first page is started again.
 */
export async function launch(type: BrowserType, args: readonly string[] = [], channel?: string): Promise<Browser> {
  for (let left = FIRST_PAGE.tries; left > 0; left--) {
    // One start after the other.
    // oxlint-disable-next-line no-await-in-loop
    const browser = await start(type, args, channel);
    // oxlint-disable-next-line no-await-in-loop
    if (await showsPages(browser)) return browser;
    console.log(`--  ${type.name()} opened no page in ${FIRST_PAGE.timeout / 1000} s`);
    // oxlint-disable-next-line no-await-in-loop
    await Promise.race([browser.close().catch(() => {}), setTimeout(FIRST_PAGE.timeout)]);
  }
  throw new Error(`${type.name()} started ${FIRST_PAGE.tries} times and never opened a page.`);
}
