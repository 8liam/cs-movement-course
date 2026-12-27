import { expect, it } from 'vitest';
import { emptyMap } from '../map-file/empty-map';
import { LIMITS } from '../map-file/map-file.config';
import { writeMap } from '../map-file/write-map';
import { memoryStore } from '../map-store/memory-store';
import { MapShelf, freshTitle, idFor } from './map-shelf';
import { SHELF_TEXT } from './map-shelf.config';

const text = (title: string): string => writeMap({ ...emptyMap('surf'), title });

it('makes ids out of titles', () => {
  expect(['Über Hop!', "Liv's map", '  A  b ', '日本', 'con', 'x'.repeat(200)].map(idFor)).toEqual(['uber-hop', 'livs-map', 'a-b', 'map', 'map', 'x'.repeat(LIMITS.id)]);
  expect(freshTitle('My map', ['My map', null, 'My map 2'])).toBe('My map 3');
});

it('makes, copies and lists maps, and never writes over one', async () => {
  const shelf = new MapShelf(memoryStore({ maps: { first: text('First'), broken: '{' } }));
  expect(await shelf.make(' First ', 'kz')).toEqual({ ok: true, id: 'first-2' });
  expect(await shelf.copy('first')).toEqual({ ok: true, id: 'first-copy' });
  expect(await shelf.make('  ', 'kz')).toEqual({ ok: false, message: SHELF_TEXT.noTitle });
  expect(await shelf.copy('broken')).toEqual({ ok: false, message: SHELF_TEXT.broken });
  const list = await shelf.list();
  expect(list?.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
    { id: 'broken', title: null, mode: null },
    { id: 'first', title: 'First', mode: 'surf' },
    { id: 'first-2', title: 'First', mode: 'kz' },
    { id: 'first-copy', title: 'First copy', mode: 'surf' },
  ]);
});

it('renames the title and the file, and deletes', async () => {
  const store = memoryStore({ maps: { first: text('First'), second: text('Second') } });
  const shelf = new MapShelf(store);
  expect(await shelf.rename('first', 'Second')).toEqual({ ok: true, id: 'second-2' });
  expect(store.textOf('first')).toBeUndefined();
  expect(store.textOf('second-2')).toBe(text('Second'));
  expect(await shelf.rename('second', 'SECOND')).toEqual({ ok: true, id: 'second' });
  expect(await shelf.remove('second')).toEqual({ ok: true, id: 'second' });
  expect(store.textOf('second')).toBeUndefined();
  store.setOffline(true);
  expect(await shelf.list()).toBeNull();
  expect(await shelf.remove('second-2')).toEqual({ ok: false, message: SHELF_TEXT.offline });
});
