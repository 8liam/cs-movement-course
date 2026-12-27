import type { Browser, BrowserType } from 'playwright-core';
import { LAUNCH_TIMEOUT } from './browsers.config.ts';
import { newestCached } from './find-browser.ts';

/** The one this version of Playwright wants, or else the newest one that is there. `channel` picks another build of it. */
export async function launch(type: BrowserType, args: readonly string[] = [], channel?: string): Promise<Browser> {
  const options = { timeout: LAUNCH_TIMEOUT, args: [...args] };
  try {
    return await type.launch(channel === undefined ? options : { ...options, channel });
  } catch (error) {
    const executablePath = newestCached(type);
    if (executablePath === null) throw error;
    return type.launch({ ...options, executablePath });
  }
}
