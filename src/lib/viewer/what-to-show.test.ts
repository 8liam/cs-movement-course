import { describe, expect, it } from 'vitest';
import type { Board, BoardEntry, ListId } from '../../board/board-file';
import { BOARD_VERSION } from '../../board/board-file.config';
import { createBoardSource } from '../../board/board-source';
import type { BoardSource, Found } from '../../board/board-source';
import { layMap } from '../map-file/lay-map';
import { mapWith } from '../testing/map-files';
import { askForBoard, loadRanked } from './run-loader';
import { linkTo, recordOf, startFor } from './what-to-show';

const HASH = 'a'.repeat(64);

function entry(id: number, teleports = 0): BoardEntry {
  return { user: { id, login: `player-${id}` }, ticks: 100 + id, falls: 0, teleports, issue: id, day: '2026-12-27' };
}

function boardWith(lists: Partial<Record<ListId, readonly BoardEntry[]>>): Board {
  const list = (id: ListId): Board['lists'][ListId] => ({ count: lists[id]?.length ?? 0, runs: [...(lists[id] ?? [])] });
  return {
    version: BOARD_VERSION,
    map: 'me/test',
    hash: HASH,
    physics: '1',
    rules: 1,
    isOpen: true,
    note: '',
    lists: {
      '64': list('64'),
      '128': list('128'),
      '64-teleports': list('64-teleports'),
      '128-teleports': list('128-teleports'),
      '66': list('66'),
      '100': list('100'),
      '66-teleports': list('66-teleports'),
      '100-teleports': list('100-teleports'),
    },
  };
}

function sourceWith(board: Found<Board>): BoardSource {
  return {
    ...createBoardSource('nobody/nothing', () => Promise.reject(new Error('Nothing is asked.'))),
    board: () => Promise.resolve(board),
    run: () => Promise.resolve({ ok: false, reason: 'missing' }),
  };
}

describe('startFor', () => {
  it.each([
    ['', ['a'], { kind: 'map', id: 'a' }],
    ['', ['a', 'b'], { kind: 'list' }],
    ['#b', ['a', 'b'], { kind: 'map', id: 'b' }],
    ['#gone', ['a', 'b'], { kind: 'list' }],
    ['#gone', ['a'], { kind: 'map', id: 'a' }],
    ['#run=abc', ['a', 'b'], { kind: 'run', text: 'abc' }],
    ['#run=', ['a'], { kind: 'run', text: '' }],
    ['', [], { kind: 'list' }],
  ])('%j with the maps %j', (hash, ids, start) => {
    expect(startFor(hash, ids)).toEqual(start);
  });
});

describe('recordOf', () => {
  it('takes the best run without a teleport, also when one with teleports is faster', () => {
    expect(recordOf(boardWith({ '128': [entry(9), entry(10)], '128-teleports': [entry(1, 2)] }), 128)).toEqual({ kind: 'pro', place: 1, entry: entry(9) });
  });

  it('takes one with teleports when there is no other', () => {
    expect(recordOf(boardWith({ '128-teleports': [entry(1, 2)] }), 128)).toMatchObject({ kind: 'tp', place: 1 });
  });

  it('takes none of another tick rate', () => {
    expect(recordOf(boardWith({ '64': [entry(1)] }), 128)).toBeNull();
  });
});

describe('linkTo', () => {
  it('has the run in it, unless that would be too long', () => {
    expect(linkTo('https://a.test/', 'my-map', 'abc', 100)).toBe('https://a.test/#run=abc');
    expect(linkTo('https://a.test/', 'my-map', 'x'.repeat(100), 100)).toBe('https://a.test/#my-map');
    expect(linkTo('https://a.test/', 'my-map', null, 100)).toBe('https://a.test/#my-map');
  });
});

describe('what a board gives', () => {
  const room = layMap(mapWith(), 'test');
  it.each(['missing', 'offline', 'broken'] as const)('says that it is %s', async (reason) => {
    expect(await askForBoard(sourceWith({ ok: false, reason }), room, HASH)).toEqual({ ok: false, reason });
  });

  it('is off without a leaderboard', async () => {
    expect(await askForBoard(null, room, HASH)).toEqual({ ok: false, reason: 'off' });
  });

  it('has no record while nobody finished', async () => {
    const board = boardWith({});
    expect(await askForBoard(sourceWith({ ok: true, value: board }), room, HASH)).toEqual({ ok: true, board, record: null });
  });

  it('gives no run when the file is gone', async () => {
    expect(await loadRanked(sourceWith({ ok: false, reason: 'missing' }), room, HASH, { kind: 'pro', place: 1, entry: entry(1) })).toBeNull();
  });
});
