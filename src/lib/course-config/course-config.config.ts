export const CONFIG_FILE = 'course.config.ts';
export const TITLE_LENGTH = 80;
export const DEFAULT_TITLE = 'My course';
/** Where the boards are unless a project says something else. */
export const DEFAULT_LEADERBOARD = '8liam/cs-movement-maps';
/** The owner and the name of a repository on GitHub, as GitHub allows them. */
export const REPOSITORY_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.{1,2}$)[\w.-]{1,100}$/;

export const CONFIG_TEXT = {
  title: `title has to be text in quotes, with 1 to ${TITLE_LENGTH} characters.`,
  unknown: (keys: readonly string[]) => `${keys.map((key) => `"${key}"`).join(', ')} does not belong here. Check the spelling. Possible are title and leaderboard.`,
  leaderboard: `leaderboard has to be a repository on GitHub in quotes, like "${DEFAULT_LEADERBOARD}", or false for none.`,
  shape: 'The file has to end with a group of settings, like: export default defineCourse({ title: "My course" });',
  broken: (reason: string) => `The file cannot be read. ${reason}`,
} as const;
