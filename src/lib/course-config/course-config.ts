import { z } from 'zod';
import { CONFIG_TEXT, DEFAULT_LEADERBOARD, REPOSITORY_PATTERN, TITLE_LENGTH } from './course-config.config';

export const courseConfigSchema = z.strictObject(
  {
    title: z.string(CONFIG_TEXT.title).trim().min(1, CONFIG_TEXT.title).max(TITLE_LENGTH, CONFIG_TEXT.title),
    leaderboard: z.union([z.literal(false), z.string().regex(REPOSITORY_PATTERN, CONFIG_TEXT.leaderboard)], CONFIG_TEXT.leaderboard).default(DEFAULT_LEADERBOARD),
  },
  { error: (issue) => (issue.code === 'unrecognized_keys' ? CONFIG_TEXT.unknown(issue.keys) : CONFIG_TEXT.shape) },
);

/** What the owner of a project sets in `course.config.ts`. */
export interface CourseConfig {
  /** The name of the site. It is in the menu and on the tab of the browser. */
  readonly title: string;
  /**
   * The repository on GitHub that has the boards, as `owner/repository`. `8liam/cs-movement-maps` when left out,
   * and `false` for a site without any.
   */
  readonly leaderboard?: string | false;
}

/** The settings with everything that was left out filled in. */
export type CourseSettings = z.infer<typeof courseConfigSchema>;

/** Gives the settings of a project back as they are. It is there so that a text editor can help with them. */
export function defineCourse(config: CourseConfig): CourseConfig {
  return config;
}
