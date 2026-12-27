export const CONFIG_FILE = 'course.config.ts';
export const TITLE_LENGTH = 80;
export const DEFAULT_TITLE = 'My course';

export const CONFIG_TEXT = {
  title: `title has to be text in quotes, with 1 to ${TITLE_LENGTH} characters.`,
  unknown: (keys: readonly string[]) => `${keys.map((key) => `"${key}"`).join(', ')} does not belong here. Check the spelling. Possible is title.`,
  shape: 'The file has to end with a group of settings, like: export default defineCourse({ title: "My course" });',
  broken: (reason: string) => `The file cannot be read. ${reason}`,
} as const;
