import { describe, expect, it } from 'vitest';
import { LIMITS } from '../map-file/map-file.config';
import { cleanLogin, cleanName, loginProblem, nameProblem } from './publish-names';
import { NAME_TEXT } from './publish.config';

describe('a name on GitHub', () => {
  it.each(['a', 'some-one', '8liam', 'Some-One', 'a'.repeat(39), 'someone_corp'])('can be %s', (login) => {
    expect(loginProblem(login)).toBeNull();
  });

  it.each(['-a', 'a-', 'a--b', 'a b', 'a.b', 'ä', '../a', 'a/b', '<b>', 'a'.repeat(40)])('can not be %s', (login) => {
    expect(loginProblem(login)).toBe(NAME_TEXT.login);
  });

  it('can not be empty or a device of Windows', () => {
    expect(loginProblem('')).toBe(NAME_TEXT.noLogin);
    expect(loginProblem('con')).toBe(NAME_TEXT.loginDevice);
  });

  it.each([' Some-One ', '@some-one', 'https://github.com/Some-One', 'github.com/some-one/'])('is found in %j', (typed) => {
    expect(cleanLogin(typed)).toBe('some-one');
  });
});

describe('the name of a file', () => {
  it.each(['night-surf', '2', 'a'.repeat(LIMITS.id)])('can be %s', (name) => {
    expect(nameProblem(name)).toBeNull();
  });

  it.each([['', NAME_TEXT.noName], ['a b', NAME_TEXT.name], ['../x', NAME_TEXT.name], ['a_b', NAME_TEXT.name], ['a'.repeat(LIMITS.id + 1), NAME_TEXT.name], ['hub', NAME_TEXT.nameTaken], ['nul', NAME_TEXT.nameTaken]])('can not be %j', (name, problem) => {
    expect(nameProblem(name)).toBe(problem);
  });

  it('goes without its extension and in lower case', () => {
    expect(cleanName(' Night-Surf.JSON ')).toBe('night-surf');
  });
});
