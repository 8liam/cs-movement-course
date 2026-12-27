import { describe, expect, it } from 'vitest';
import { courseConfigSchema } from './course-config';
import { CONFIG_TEXT, DEFAULT_LEADERBOARD } from './course-config.config';

function read(leaderboard: unknown): unknown {
  const result = courseConfigSchema.safeParse({ title: 'A', leaderboard });
  return result.success ? result.data.leaderboard : result.error.issues.map(({ message }) => message);
}

describe('the leaderboard of a project', () => {
  it('is the shared one when nothing is said', () => {
    expect(courseConfigSchema.parse({ title: 'A' })).toEqual({ title: 'A', leaderboard: DEFAULT_LEADERBOARD });
  });

  it.each(['someone/maps', 'a/b', 'Some-One/my.maps_2', false])('can be %j', (value) => {
    expect(read(value)).toBe(value);
  });

  it.each([true, null, '', 'maps', 'a/b/c', 'https://github.com/a/b', 'a/..', '../b', 'a/b?x', 'a/b#', 'a b/c', '-a/b', 'a/<b>', 1])('can not be %j', (value) => {
    expect(read(value)).toEqual([CONFIG_TEXT.leaderboard]);
  });
});
