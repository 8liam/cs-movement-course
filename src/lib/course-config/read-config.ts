import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FileNote } from '../map-store/map-store.schema';
import { courseConfigSchema } from './course-config';
import type { CourseSettings } from './course-config';
import { CONFIG_FILE, CONFIG_TEXT, DEFAULT_LEADERBOARD, DEFAULT_TITLE } from './course-config.config';

export interface ConfigReading {
  readonly config: CourseSettings;
  readonly problems: readonly FileNote[];
}

const FALLBACK: CourseSettings = { title: DEFAULT_TITLE, leaderboard: DEFAULT_LEADERBOARD };

function fail(...messages: readonly string[]): ConfigReading {
  return { config: FALLBACK, problems: [{ file: CONFIG_FILE, messages }] };
}

/** Runs `course.config.ts`, which Node can do as it is. Without the file everything has its default. */
export async function readConfig(root: string): Promise<ConfigReading> {
  const path = join(root, CONFIG_FILE);
  const stats = await stat(path).catch(() => null);
  if (stats === null) return { config: FALLBACK, problems: [] };
  let loaded: unknown;
  try {
    // Node keeps what it has loaded by address, so a changed file needs a new one.
    loaded = await import(/* @vite-ignore */ `${pathToFileURL(path).href}?changed=${stats.mtimeMs}`);
  } catch (error) {
    return fail(CONFIG_TEXT.broken(error instanceof Error ? (error.message.trim().split('\n')[0] ?? '') : String(error)));
  }
  const raw = typeof loaded === 'object' && loaded !== null && 'default' in loaded ? loaded.default : undefined;
  const result = courseConfigSchema.safeParse(raw);
  return result.success ? { config: result.data, problems: [] } : fail(...result.error.issues.map(({ message }) => message));
}
