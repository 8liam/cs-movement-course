import { describe, expect, it } from 'vitest';
import { FORM_ADDRESS_LIMIT } from '../../board/board-source.config';
import { emptyMap } from '../map-file/empty-map';
import { writeMap } from '../map-file/write-map';
import { mapAddress, publishPage, pullsAddress } from './publish-address';

const MAP = { owner: 'some-one', id: 'night-surf' };
const REPOSITORY = '8liam/cs-movement-maps';

describe('the page on GitHub that takes a map', () => {
  it('has the folder, the name and the whole text of a small map', () => {
    const text = writeMap(emptyMap('surf'));
    const { address, hasFile } = publishPage(REPOSITORY, MAP, text, 'new');
    expect(hasFile).toBe(true);
    const { origin, pathname, searchParams } = new URL(address);
    expect(origin + pathname).toBe('https://github.com/8liam/cs-movement-maps/new/main');
    expect(address).toContain('?filename=maps/some-one/night-surf.json&value=');
    expect(Object.fromEntries(searchParams)).toEqual({ filename: 'maps/some-one/night-surf.json', value: text });
  });

  it.each(['a&filename=b', '100% + #1?', 'Über "Hop" \u{1F600}', "it's <b>\n\ttab\\", '%3A%2C%2F', 'a:b,c/d'])('gives back %j as it was', (text) => {
    const { address } = publishPage(REPOSITORY, MAP, text, 'new');
    expect(new URL(address).searchParams.get('value')).toBe(text);
    expect([...new URL(address).searchParams.keys()]).toEqual(['filename', 'value']);
    expect(new URL(address).hash).toBe('');
  });

  it('goes without the map from the first character that is too many', () => {
    const { length } = publishPage(REPOSITORY, MAP, '', 'new').address;
    const room = FORM_ADDRESS_LIMIT - length;
    expect(publishPage(REPOSITORY, MAP, 'a'.repeat(room), 'new')).toMatchObject({ hasFile: true });
    expect(publishPage(REPOSITORY, MAP, 'a'.repeat(room), 'new').address).toHaveLength(FORM_ADDRESS_LIMIT);
    expect(publishPage(REPOSITORY, MAP, 'a'.repeat(room + 1), 'new')).toEqual({
      way: 'new', hasFile: false, address: 'https://github.com/8liam/cs-movement-maps/new/main?filename=maps/some-one/night-surf.json',
    });
  });

  it('is the one that changes the file for a map that is there', () => {
    expect(publishPage(REPOSITORY, MAP, '{}', 'update')).toEqual({
      way: 'update', hasFile: false, address: 'https://github.com/8liam/cs-movement-maps/edit/main/maps/some-one/night-surf.json',
    });
  });
});

it('names the page of the map on the site, or the file in another repository', () => {
  expect(mapAddress(REPOSITORY, MAP)).toBe('https://cs-movement.unsurf.sh/maps/some-one/night-surf');
  expect(mapAddress('other/maps', MAP)).toBe('https://github.com/other/maps/blob/main/maps/some-one/night-surf.json');
  expect(new URL(pullsAddress(REPOSITORY, 'some-one')).searchParams.get('q')).toBe('is:pr author:some-one');
});
