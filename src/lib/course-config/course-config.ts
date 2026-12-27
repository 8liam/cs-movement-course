import { z } from 'zod';
import { CONFIG_TEXT, TITLE_LENGTH } from './course-config.config';

export const courseConfigSchema = z.strictObject(
  { title: z.string(CONFIG_TEXT.title).trim().min(1, CONFIG_TEXT.title).max(TITLE_LENGTH, CONFIG_TEXT.title) },
  { error: (issue) => (issue.code === 'unrecognized_keys' ? CONFIG_TEXT.unknown(issue.keys) : CONFIG_TEXT.shape) },
);

/** What the owner of a project sets in `course.config.ts`. */
export interface CourseConfig {
  /** The name of the site. It is in the menu and on the tab of the browser. */
  readonly title: string;
}

/** Gives the settings of a project back as they are. It is there so that a text editor can help with them. */
export function defineCourse(config: CourseConfig): CourseConfig {
  return config;
}
