import { describe, expect, it } from 'vitest';
import { LONGEST_NAME, nameOf, ownerOf, readName } from './board-map';

describe('the owner of a map', () => {
  it.each([['8liam', '8liam'], ['Some-One', 'some-one'], ['name_company', 'name_company']])('%s has the folder %s', (login, folder) => {
    expect(ownerOf(login)).toBe(folder);
  });

  it.each(['', '.', '..', '-a', 'a/b', 'a\\b', 'a b', 'app[bot]', 'a\n', 'CON', 'lpt1', '\u212Aelvin', 'a'.repeat(61)])('%j has none', (login) => {
    expect(ownerOf(login)).toBeNull();
  });
});

describe('the name of a map', () => {
  it('has the owner in front', () => {
    const map = { owner: 'some-one', id: 'long-bend' };
    expect(nameOf(map)).toBe('some-one/long-bend');
    expect(readName('some-one/long-bend')).toEqual(map);
    expect(readName(`${'a'.repeat(60)}/${'b'.repeat(LONGEST_NAME - 61)}`)).not.toBeNull();
  });

  it.each(['long-bend', '/long-bend', 'a/', 'a//b', 'a/b/c', 'A/b', 'a/B', '../b', 'a/..', 'a/b\n', ' a/b', 'con/b', ''])('is not %j', (name) => {
    expect(readName(name)).toBeNull();
  });
});
