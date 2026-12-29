import { describe, expect, it } from 'vitest';
import type { Board } from '../../board/board-file';
import { fileText } from '../../board/board-file';
import { makeBoard } from '../../board/make-board';
import { emptyMap } from '../map-file/empty-map';
import { layMap } from '../map-file/lay-map';
import { LIMITS } from '../map-file/map-file.config';
import type { MapFile } from '../map-file/map-file.types';
import { mapHash } from '../map-file/map-hash';
import { writeMap } from '../map-file/write-map';
import { createPublishSource } from './publish-source';
import type { Standing } from './publish-source';

const NAME = { owner: 'some-one', id: 'hops' };
const MAP = emptyMap('bhop');
const MOVED: MapFile = { ...MAP, spawn: { ...MAP.spawn, at: [1, 0, 0] } };
const hashOf = (map: MapFile): string => mapHash(layMap(map, NAME.id));
const FILE = 'maps/some-one/hops.json';

function board(name: string, version: number, map: MapFile, change: Partial<Board> = {}): Record<string, string> {
  return { [`boards/${hashOf(map)}.json`]: fileText({ ...makeBoard(name, version, hashOf(map), []), ...change }) };
}

function list(...maps: readonly string[]): Record<string, string> {
  return { 'maps.json': JSON.stringify({ version: 1, maps: maps.map((map) => ({ map, title: 'A', mode: 'bhop' })) }) };
}

async function look(files: Readonly<Record<string, string>>, map = MAP): Promise<Standing> {
  const root = 'https://raw.githubusercontent.com/some/maps/main/';
  return createPublishSource('some/maps', async (address) => {
    const file = files[address.slice(root.length)];
    return file === undefined ? new Response('404: Not Found', { status: 404 }) : new Response(file);
  }).standing(NAME, map);
}

describe('a map and the one on GitHub', () => {
  it('is new, and names the other maps of the person', async () => {
    expect(await look({})).toEqual({ kind: 'new', others: [] });
    expect(await look(list('some-one/slide', 'other/hops'))).toEqual({ kind: 'new', others: ['slide'] });
  });

  it('is the same, whatever the spaces in the file', async () => {
    const files = { [FILE]: JSON.stringify(MAP), ...list('some-one/hops'), ...board('some-one/hops', 2, MAP) };
    expect(await look(files)).toEqual({ kind: 'same', version: 2, runs: 0, isListed: true });
  });

  it('keeps its board when only the title is another', async () => {
    const files = { [FILE]: writeMap(MAP), ...list('some-one/hops'), ...board('some-one/hops', 1, MAP) };
    expect(await look(files, { ...MAP, title: 'Another' })).toMatchObject({ kind: 'looks', version: 1 });
  });

  it('is a new version when it plays in another way, and counts the runs on the old one', async () => {
    const old = board('some-one/hops', 3, MAP, { lists: { ...makeBoard('a/b', 1, hashOf(MAP), []).lists, '64': { count: 4, runs: [] } } });
    expect(await look({ [FILE]: writeMap(MAP), ...old }, MOVED)).toEqual({ kind: 'plays', version: 3, runs: 4, isListed: false });
  });

  it('has no number before its board is made', async () => {
    expect(await look({ [FILE]: writeMap(MAP) })).toEqual({ kind: 'same', version: null, runs: 0, isListed: false });
  });

  it('is kept out by the board of another map, as in the check', async () => {
    expect(await look(board('other/hops', 1, MAP, { isOpen: false }))).toEqual({ kind: 'taken', by: 'other/hops' });
    expect(await look(board('some-one/slide', 1, MAP))).toEqual({ kind: 'taken', by: 'some-one/slide' });
    expect(await look(board('some-one/slide', 1, MAP, { isOpen: false }))).toMatchObject({ kind: 'new' });
  });

  it('says when the file is broken or too large', async () => {
    expect(await look({ [FILE]: '<html>' })).toEqual({ kind: 'broken' });
    expect(await look({ [FILE]: ' '.repeat(LIMITS.file + 1) })).toEqual({ kind: 'broken' });
  });

  it('does without a list and a board that are not as they should be', async () => {
    const files = { [FILE]: writeMap(MAP), 'maps.json': '{"version":9}', [`boards/${hashOf(MAP)}.json`]: '[]' };
    expect(await look(files)).toEqual({ kind: 'same', version: null, runs: 0, isListed: false });
  });

  it.each([['no network', () => Promise.reject(new TypeError('Failed to fetch'))], ['too many questions', () => Promise.resolve(new Response('', { status: 429 }))]])('is offline with %s', async (_, ask) => {
    expect(await createPublishSource('some/maps', ask).standing(NAME, MAP)).toEqual({ kind: 'offline' });
  });
});
