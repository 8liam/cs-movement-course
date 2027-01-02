import { readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { emptyMap } from '../lib/map-file/empty-map';
import { layMap } from '../lib/map-file/lay-map';
import type { MapFile } from '../lib/map-file/map-file.types';
import { mapHash } from '../lib/map-file/map-hash';
import { crc32, fromBase64Url, toBase64Url } from '../lib/replay/replay-bytes';
import { hopping, issueBody, makeRepository, runText, stepping } from '../lib/testing/board-repository';
import type { TestRepository } from '../lib/testing/board-repository';
import type { Board, ListId } from './board-file';
import { BOARD_LIMITS } from './board-file.config';
import { BoardFolder } from './board-folder';
import { readBoardState } from './check-change';
import { judgeIssue } from './judge-issue';
import { readResult, resultText } from './result';
import type { AcceptedRun } from './result';
import { storeRun } from './store-run';
import { syncBoards } from './sync-boards';
import { takeRunAway } from './take-away';

const DAY = '2026-12-27';
const HOPS = emptyMap('bhop');
const STEPS = emptyMap('kz');
const HASH = mapHash(layMap(HOPS));

let repository: TestRepository;
let folder: BoardFolder;
let issues = 0;

beforeEach(async () => {
  repository = await makeRepository({ 'mapper/hops': HOPS, 'mapper/steps': STEPS });
  folder = new BoardFolder(repository.root);
  issues = 0;
});
afterEach(() => repository.remove());

async function judge(user: number, map: string, run: string, issue = ++issues, day = DAY): Promise<AcceptedRun | string> {
  const result = await judgeIssue(repository.root, { issue: { number: issue, body: issueBody(map, run), user: { id: user, login: `person-${user}` } } }, day);
  return result.kind === 'accepted' ? result : result.reason;
}

/** From the issue to the files. Gives why not, or null when it was stored. */
async function send(user: number, map: string, run: string, issue?: number, day = DAY): Promise<string | null> {
  const judged = await judge(user, map, run, issue, day);
  if (typeof judged === 'string') return judged;
  const storing = await storeRun(folder, judged, day);
  return storing.kind === 'refused' ? storing.reason : null;
}

async function boardOf(hash: string): Promise<Board> {
  const board = await folder.board(hash);
  if (board === null) throw new Error('There is no board.');
  return board;
}

async function listed(hash: string, list: ListId): Promise<readonly string[]> {
  const board = await folder.board(hash);
  return (board?.lists[list].runs ?? []).map(({ user, ticks }) => `${user.login} ${ticks}`);
}

describe('a board', () => {
  it('gets a run, with a file for it and the day of the person', async () => {
    const run = await runText(HOPS);
    const judged = await judge(5, 'mapper/hops', run);
    if (typeof judged === 'string') throw new Error(judged);
    const storing = await storeRun(folder, judged, DAY);
    expect(storing).toEqual({ kind: 'stored', paths: [`runs/${HASH}/128/5.json`, 'people/5.json', `boards/${HASH}.json`] });
    expect(await listed(HASH, '128')).toEqual(['person-5 174']);
    const file: unknown = JSON.parse(await readFile(join(repository.root, 'runs', HASH, '128', '5.json'), 'utf8'));
    expect(file).toMatchObject({ user: { id: 5 }, issue: 1, day: DAY, map: 'mapper/hops', ticks: 174, data: run });
  });

  it('has the fastest run of each person, fastest first, and first come first of two that are the same', async () => {
    expect(await send(1, 'mapper/hops', await runText(HOPS, hopping({ rest: 20 })))).toBeNull();
    expect(await send(2, 'mapper/hops', await runText(HOPS, hopping({ rest: 10 })))).toBeNull();
    expect(await send(3, 'mapper/hops', await runText(HOPS, hopping({ rest: 10, wait: 5 })))).toBeNull();
    expect(await listed(HASH, '128')).toEqual(['person-2 187', 'person-3 187', 'person-1 206']);
    expect(await send(1, 'mapper/hops', await runText(HOPS))).toBeNull();
    expect(await listed(HASH, '128')).toEqual(['person-1 174', 'person-2 187', 'person-3 187']);
    expect((await folder.board(HASH))?.lists['128'].count).toBe(3);
  });

  it('has lists for 66 and 100 ticks once there is a run, and reads older files without them', async () => {
    const maps = { 'mapper/sixty': { ...HOPS, movement: 'ksf' }, 'mapper/hundred': { ...HOPS, movement: 'ksf', tickRate: 100 } } as const;
    await repository.remove();
    repository = await makeRepository({ 'mapper/hops': HOPS, ...maps });
    folder = new BoardFolder(repository.root);
    const filed = async (map: string): Promise<readonly string[]> => {
      const text = await readFile(join(repository.root, 'boards', `${map}.json`), 'utf8');
      return Object.keys(z.object({ lists: z.looseObject({}) }).parse(JSON.parse(text)).lists);
    };
    const first = ['64', '64-teleports', '128', '128-teleports'];
    expect(await send(1, 'mapper/hops', await runText(HOPS))).toBeNull();
    expect((await filed(HASH)).toSorted()).toEqual(first.toSorted());
    expect((await boardOf(HASH)).lists['66']).toEqual({ count: 0, runs: [] });
    for (const [name, rate] of [['mapper/sixty', '66'], ['mapper/hundred', '100']] as const) {
      const hash = mapHash(layMap(maps[name]));
      expect(await send(2, name, await runText(maps[name]))).toBeNull();
      expect((await filed(hash)).toSorted()).toEqual([...first, rate].toSorted());
      expect((await listed(hash, rate)).length).toBe(1);
    }
  });

  it('goes by when a run came, and not by the number of its issue', async () => {
    expect(await send(2, 'mapper/hops', await runText(HOPS, hopping({ rest: 10 })), 100)).toBeNull();
    expect(await send(1, 'mapper/hops', await runText(HOPS, hopping({ rest: 10, wait: 5 })), 1)).toBeNull();
    expect(await listed(HASH, '128')).toEqual(['person-2 187', 'person-1 187']);
  });

  it('is not written when a file is in the place of another', async () => {
    const other = mapHash(layMap(STEPS));
    expect(await send(1, 'mapper/hops', await runText(HOPS))).toBeNull();
    const judged = await judge(2, 'mapper/hops', await runText(HOPS, hopping({ wait: 5 })));
    if (typeof judged === 'string') throw new Error(judged);
    const [runs, boards] = [join(repository.root, 'runs', HASH, '128'), join(repository.root, 'boards')];
    await rename(join(runs, '1.json'), join(runs, '3.json'));
    await expect(storeRun(folder, judged, DAY)).rejects.toThrow('in the wrong place');
    await rename(join(boards, `${other}.json`), join(boards, `${HASH}.json`));
    await expect(storeRun(folder, judged, DAY)).rejects.toThrow('the board of another map');
  });

  it('puts the runs of a map with 64 ticks into the list for them', async () => {
    const map: MapFile = { ...HOPS, tickRate: 64 };
    await repository.putMap('mapper/slow', map);
    await syncBoards(repository.root);
    const hash = mapHash(layMap(map));
    expect(hash).not.toBe(HASH);
    expect(await send(1, 'mapper/slow', await runText(map))).toBeNull();
    expect([await listed(hash, '64'), await listed(hash, '128')]).toEqual([['person-1 87'], []]);
  });

  it('keeps runs with and without teleports apart', async () => {
    const hash = mapHash(layMap(STEPS));
    expect(await send(1, 'mapper/steps', await runText(STEPS, stepping(false)))).toBeNull();
    expect(await send(1, 'mapper/steps', await runText(STEPS, stepping(true)))).toBeNull();
    expect(await listed(hash, '128')).toHaveLength(1);
    expect(await listed(hash, '128-teleports')).toHaveLength(1);
    expect((await folder.board(hash))?.lists['128-teleports'].runs[0]).toMatchObject({ teleports: 1 });
  });

  it('refuses a run that is no faster than the one the person has', async () => {
    expect(await send(1, 'mapper/hops', await runText(HOPS))).toBeNull();
    expect(await send(1, 'mapper/hops', await runText(HOPS, hopping({ rest: 10 })))).toBe('slower');
    // Another run with as many ticks.
    expect(await send(1, 'mapper/hops', await runText(HOPS, hopping({ rest: 1 })))).toBe('slower');
    expect(await listed(HASH, '128')).toEqual(['person-1 174']);
  });

  it('refuses the same run from anybody, also when it is written as other text', async () => {
    const run = await runText(HOPS);
    expect(await send(1, 'mapper/hops', run)).toBeNull();
    const packed = deflateRawSync(inflateRawSync(fromBase64Url(run).subarray(0, -4)), { level: 1, memLevel: 1, strategy: 2 });
    const bytes = new Uint8Array(packed.length + 4);
    bytes.set(packed);
    new DataView(bytes.buffer).setUint32(packed.length, crc32(packed), true);
    const other = toBase64Url(bytes);
    expect(other).not.toBe(run);
    expect(await send(1, 'mapper/hops', run)).toBe('same-run');
    expect(await send(2, 'mapper/hops', run)).toBe('same-run');
    expect(await send(2, 'mapper/hops', other)).toBe('same-run');
  });

  it('says the same again when a workflow is started again', async () => {
    const run = await runText(HOPS);
    expect(await send(1, 'mapper/hops', run, 9)).toBeNull();
    const again = await judge(1, 'mapper/hops', run, 9);
    if (typeof again === 'string') throw new Error(again);
    expect(await storeRun(folder, again, DAY)).toEqual({ kind: 'stored', paths: [] });
  });

  it('looks again before it stores: another run may have come in between', async () => {
    const [fast, slow] = [await judge(1, 'mapper/hops', await runText(HOPS)), await judge(1, 'mapper/hops', await runText(HOPS, hopping({ rest: 10 })))];
    if (typeof fast === 'string' || typeof slow === 'string') throw new Error('Refused.');
    expect(await storeRun(folder, fast, DAY)).toMatchObject({ kind: 'stored' });
    expect(await storeRun(folder, slow, DAY)).toEqual({ kind: 'refused', reason: 'slower' });
  });

  it('takes only so many runs of a person in a day', async () => {
    await folder.writePerson(1, { version: 1, day: DAY, stored: BOARD_LIMITS.storedPerDay - 1 });
    const last = await runText(HOPS, hopping({ rest: 10 }));
    expect(await send(1, 'mapper/hops', last, 50)).toBeNull();
    expect(await send(1, 'mapper/hops', await runText(HOPS))).toBe('too-many');
    // The one that filled the day is there, also when its workflow is started again.
    expect(await send(1, 'mapper/hops', last, 50)).toBeNull();
    expect(await send(2, 'mapper/hops', await runText(HOPS))).toBeNull();
    expect(await send(1, 'mapper/hops', await runText(HOPS, hopping({ wait: 5 })), undefined, '2026-12-28')).toBeNull();
    expect(await folder.person(1)).toEqual({ version: 1, day: '2026-12-28', stored: 1 });
  });

  it('shows a hundred and counts all', async () => {
    const judged = await judge(1, 'mapper/hops', await runText(HOPS));
    if (typeof judged === 'string') throw new Error(judged);
    const { version: _, kind: __, ...about } = judged;
    for (let id = 1; id <= 105; id++) {
      await folder.writeRun({ version: 1, day: DAY, issue: id, order: id, user: { id, login: `p${id}` }, ...about.run, ticks: 1000 - id, print: id.toString(16).padStart(64, '0') });
    }
    expect(await storeRun(folder, { ...judged, user: { id: 500, login: 'last' } }, DAY)).toMatchObject({ kind: 'stored' });
    const list = (await folder.board(HASH))?.lists['128'];
    expect(list?.count).toBe(106);
    expect(list?.runs).toHaveLength(BOARD_LIMITS.shown);
    expect(list?.runs[0]?.user.login).toBe('last');
    // The game reads no more than this.
    expect((await readFile(join(repository.root, 'boards', `${HASH}.json`))).length).toBeLessThan(BOARD_LIMITS.boardFile / 4);
  });
});

describe('a result', () => {
  it('is nothing when anything about it is not as it has to be', async () => {
    const judged = await judge(1, 'mapper/hops', await runText(HOPS));
    if (typeof judged === 'string') throw new Error(judged);
    const { run } = judged;
    const wrong: readonly unknown[] = [
      null,
      [],
      { ...judged, more: 1 },
      { ...judged, version: 2 },
      { ...judged, kind: 'refused' },
      { ...judged, issue: '1; id' },
      { ...judged, user: { id: '../1', login: 'a' } },
      { ...judged, user: { id: 1, login: '`id`' } },
      { ...judged, run: { ...run, hash: '../../x' } },
      { ...judged, run: { ...run, map: '../maps' } },
      { ...judged, run: { ...run, ticks: -1 } },
      { ...judged, run: { ...run, tickRate: 90 } },
      { ...judged, run: { ...run, data: 'a b' } },
      { version: 1, kind: 'refused', issue: 1, user: { id: 1, login: 'a' }, reason: 'because @you' },
      { version: 1, kind: 'refused', issue: 1, user: { id: 1, login: 'a' }, reason: 'constructor' },
    ];
    for (const value of wrong) expect(readResult(JSON.stringify(value)), JSON.stringify(value)?.slice(0, 80)).toBeNull();
    expect(readResult('{')).toBeNull();
    expect(readResult(' '.repeat(BOARD_LIMITS.resultFile + 1))).toBeNull();
    expect(readResult(resultText(judged))).toEqual(judged);
  });

  it('gets no board that is not there, closed or of another map', async () => {
    const judged = await judge(1, 'mapper/hops', await runText(HOPS));
    if (typeof judged === 'string') throw new Error(judged);
    const refused = { kind: 'refused', reason: 'no-board' };
    expect(await storeRun(folder, { ...judged, run: { ...judged.run, map: 'mapper/steps' } }, DAY)).toEqual(refused);
    expect(await storeRun(folder, { ...judged, run: { ...judged.run, hash: 'a'.repeat(64) } }, DAY)).toEqual(refused);
    await rm(join(repository.root, 'maps', 'mapper', 'hops.json'));
    await syncBoards(repository.root);
    expect(await storeRun(folder, judged, DAY)).toEqual(refused);
    expect(await readdir(repository.root)).not.toContain('runs');
  });
});

describe('making the boards', () => {
  it('changes nothing when nothing changed', async () => {
    expect(await syncBoards(repository.root)).toEqual({ paths: [], notes: [], problems: [] });
  });

  it('gives a changed map a new board and closes the old one, with its runs', async () => {
    await send(1, 'mapper/hops', await runText(HOPS));
    const moved = { ...HOPS, killY: -500 };
    await repository.putMap('mapper/hops', moved);
    const hash = mapHash(layMap(moved));
    expect(await syncBoards(repository.root)).toEqual({ paths: [`boards/${hash}.json`, `boards/${HASH}.json`], notes: [], problems: [] });
    expect(await folder.board(hash)).toMatchObject({ isOpen: true, map: 'mapper/hops', mapVersion: 2, lists: { '128': { count: 0 } } });
    expect(await folder.board(HASH)).toMatchObject({ isOpen: false, mapVersion: 1, lists: { '128': { count: 1 } } });
    await repository.putMap('mapper/hops', HOPS);
    // Nobody had a run on the second version, so nothing of it stays.
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [`boards/${hash}.json`, `boards/${HASH}.json`] });
    expect(await folder.board(HASH)).toMatchObject({ isOpen: true, mapVersion: 1, lists: { '128': { count: 1 } } });
    expect(await folder.board(hash)).toBeNull();
  });

  it('counts the versions of a map, and keeps no board that nobody has a run on', async () => {
    const versions = [-500, -600, -700].map((killY) => ({ ...HOPS, killY }));
    for (const [index, map] of versions.entries()) {
      await repository.putMap('mapper/hops', map);
      await syncBoards(repository.root);
      const { boards } = await folder.boards();
      expect(boards.filter((board) => board.map === 'mapper/hops')).toMatchObject([{ hash: mapHash(layMap(map)), isOpen: true, mapVersion: index + 2 }]);
    }
  });

  it('gives a board from before there were versions its number, and keeps its runs', async () => {
    await send(1, 'mapper/hops', await runText(HOPS));
    const board = await folder.board(HASH);
    if (board === null) throw new Error('There is no board.');
    const { mapVersion: _, ...old } = board;
    await folder.writeBoard(old);
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [`boards/${HASH}.json`] });
    expect(await folder.board(HASH)).toEqual({ ...board, mapVersion: 1 });
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [] });
  });

  it('gives an old board without a number the one before, when its map changed in the same moment', async () => {
    await send(1, 'mapper/hops', await runText(HOPS));
    const board = await folder.board(HASH);
    if (board === null) throw new Error('There is no board.');
    const { mapVersion: _, ...old } = board;
    await folder.writeBoard(old);
    const moved = { ...HOPS, killY: -500 };
    await repository.putMap('mapper/hops', moved);
    await syncBoards(repository.root);
    expect(await folder.board(HASH)).toEqual({ ...board, isOpen: false, mapVersion: 1 });
    expect(await folder.board(mapHash(layMap(moved)))).toMatchObject({ isOpen: true, mapVersion: 2 });
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [] });
  });

  it('leaves an old board alone when its runs can not be read', async () => {
    await send(1, 'mapper/hops', await runText(HOPS));
    await writeFile(join(repository.root, 'runs', HASH, '128', '1.json'), '{');
    await repository.putMap('mapper/hops', { ...HOPS, killY: -500 });
    await syncBoards(repository.root);
    expect(await folder.board(HASH)).toMatchObject({ isOpen: false });
  });

  it('shares a board between two maps that are the same, and says so', async () => {
    await repository.putMap('mapper/also-hops', HOPS);
    const { paths, notes } = await syncBoards(repository.root);
    expect(paths).toEqual([]);
    expect(notes).toEqual([expect.stringContaining('mapper/also-hops')]);
  });

  it('gives two people a board each for a map with the same name', async () => {
    const theirs = { ...HOPS, killY: -500 };
    await repository.putMap('other/hops', theirs);
    const hash = mapHash(layMap(theirs));
    expect(await syncBoards(repository.root)).toEqual({ paths: [`boards/${hash}.json`], notes: [], problems: [] });
    expect([(await folder.board(HASH))?.map, (await folder.board(hash))?.map]).toEqual(['mapper/hops', 'other/hops']);
  });

  it('keeps the board and its runs when a folder gets the new name of its owner', async () => {
    await folder.writeOwner('mapper', 9);
    await send(1, 'mapper/hops', await runText(HOPS));
    await rename(join(repository.root, 'maps', 'mapper'), join(repository.root, 'maps', 'new-name'));
    await folder.writeOwner('new-name', 9);
    expect(await syncBoards(repository.root)).toMatchObject({ problems: [] });
    expect(await folder.board(HASH)).toMatchObject({ isOpen: true, map: 'new-name/hops', lists: { '128': { count: 1 } } });
    expect(await send(2, 'new-name/hops', await runText(HOPS, hopping({ wait: 5 })))).toBeNull();
  });

  it('never gives a board with runs to somebody else', async () => {
    await send(1, 'mapper/hops', await runText(HOPS));
    await repository.putMap('mapper/hops', { ...HOPS, killY: -500 });
    await syncBoards(repository.root);
    await repository.putMap('thief/hops', HOPS);
    await folder.writeOwner('mapper', 9);
    await folder.writeOwner('thief', 10);
    expect(await syncBoards(repository.root)).toEqual({ paths: [], notes: [], problems: [expect.stringMatching(/^thief\/hops is the same map as mapper\/hops was/)] });
    expect(await folder.board(HASH)).toMatchObject({ isOpen: false, map: 'mapper/hops', lists: { '128': { count: 1 } } });
  });

  it('says so when a new map comes from two people at once', async () => {
    const twice = { ...HOPS, killY: -500 };
    await repository.putMap('other/copy', twice);
    await repository.putMap('mapper/new', twice);
    expect(await syncBoards(repository.root)).toMatchObject({ problems: [expect.stringContaining('mapper/new and other/copy are the same map from different people')] });
  });

  it.each(['hops', 'Other/hops', 'con/hops', 'a b/hops'])('reports a map in the wrong place, and does all the rest: %s', async (name) => {
    await repository.putMap(name, { ...HOPS, killY: -500 });
    await repository.putMap('mapper/new', { ...HOPS, killY: -600 });
    const { paths, problems } = await syncBoards(repository.root);
    expect(problems).toEqual([expect.stringContaining('a folder with the name of their owner')]);
    expect(paths).toEqual([`boards/${mapHash(layMap({ ...HOPS, killY: -600 }))}.json`]);
  });

  it('does not follow a link in the place of a folder', async () => {
    const maps = join(repository.root, 'maps');
    await symlink(join(maps, 'mapper'), join(maps, 'other'));
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [], problems: [expect.stringContaining('maps/other')] });
  });

  it('closes nothing while a map can not be read, because one may belong to it', async () => {
    await repository.putMap('mapper/hops', { ...HOPS, title: '' });
    expect(await syncBoards(repository.root)).toEqual({ paths: [], notes: [], problems: [expect.stringContaining('maps/mapper/hops.json')] });
    expect(await folder.board(HASH)).toMatchObject({ isOpen: true });
  });

  it('makes a broken board again when nobody has a run on it, and only reports one without a map', async () => {
    const lost = `boards/${'a'.repeat(64)}.json`;
    await writeFile(join(repository.root, 'boards', `${HASH}.json`), '{');
    await writeFile(join(repository.root, lost), '{');
    expect(await syncBoards(repository.root)).toEqual({ paths: [`boards/${HASH}.json`], notes: [], problems: [expect.stringContaining(lost)] });
    expect(await folder.board(HASH)).toMatchObject({ isOpen: true, map: 'mapper/hops', mapVersion: 1 });
  });

  it('leaves a broken board with runs to a person, because its number and its owner are only in there', async () => {
    await send(1, 'mapper/hops', await runText(HOPS));
    await writeFile(join(repository.root, 'boards', `${HASH}.json`), '{');
    expect(await syncBoards(repository.root)).toEqual({ paths: [], notes: [], problems: [expect.stringContaining(HASH)] });
    const state = await readBoardState(repository.root);
    expect([...state.broken]).toEqual([[HASH, ['mapper/hops']]]);
    // Also when no map has that board now.
    await repository.putMap('mapper/hops', { ...HOPS, killY: -500 });
    expect([...(await readBoardState(repository.root)).broken.keys()]).toEqual([HASH]);
  });

  it('gives a board that is gone back to the owner of its runs, and to nobody else', async () => {
    await send(1, 'mapper/hops', await runText(HOPS));
    await folder.deleteBoard(HASH);
    await repository.putMap('mapper/hops', { ...HOPS, killY: -500 });
    await repository.putMap('thief/hops', HOPS);
    expect(await syncBoards(repository.root)).toMatchObject({ problems: [expect.stringMatching(/^thief\/hops is the same map as mapper\/hops was/)] });
    expect(await folder.board(HASH)).toBeNull();
    await repository.putMap('mapper/hops', HOPS);
    await syncBoards(repository.root);
    expect(await folder.board(HASH)).toMatchObject({ isOpen: true, map: 'mapper/hops', lists: { '128': { count: 1 } } });
  });

  it.each([
    ['somebody else has a copy of the version before', 'thief/hops', HOPS],
    ['another map can not be read', 'mapper/bad', { ...HOPS, title: '' }],
  ])('has one open board for a map that changed while %s', async (_, name, other) => {
    await folder.writeOwner('mapper', 9);
    await folder.writeOwner('thief', 10);
    await send(1, 'mapper/hops', await runText(HOPS));
    await repository.putMap(name, other);
    await syncBoards(repository.root);
    const moved = { ...HOPS, killY: -500 };
    await repository.putMap('mapper/hops', moved);
    await syncBoards(repository.root);
    const { boards } = await folder.boards();
    expect(boards.filter(({ map, isOpen }) => map === 'mapper/hops' && isOpen)).toMatchObject([{ hash: mapHash(layMap(moved)), mapVersion: 2 }]);
    expect(await folder.board(HASH)).toMatchObject({ isOpen: false, map: 'mapper/hops', mapVersion: 1, lists: { '128': { count: 1 } } });
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [] });
  });

  it('counts on when the folder got another name, and gives no number twice', async () => {
    const [second, third] = [{ ...HOPS, killY: -500 }, { ...HOPS, killY: -600 }];
    await folder.writeOwner('mapper', 9);
    await send(1, 'mapper/hops', await runText(HOPS));
    await repository.putMap('mapper/hops', second);
    await syncBoards(repository.root);
    await send(1, 'mapper/hops', await runText(second));
    await rename(join(repository.root, 'maps', 'mapper'), join(repository.root, 'maps', 'new-name'));
    await folder.writeOwner('new-name', 9);
    await repository.putMap('new-name/hops', third);
    await syncBoards(repository.root);
    expect(await folder.board(mapHash(layMap(third)))).toMatchObject({ map: 'new-name/hops', mapVersion: 3, isOpen: true });
    await repository.putMap('new-name/hops', second);
    await syncBoards(repository.root);
    expect(await folder.board(mapHash(layMap(second)))).toMatchObject({ map: 'new-name/hops', mapVersion: 2, isOpen: true, lists: { '128': { count: 1 } } });
  });

  it('takes closed boards along to the new folder, so that the old name is free for a stranger', async () => {
    const second = { ...HOPS, killY: -500 };
    await folder.writeOwner('mapper', 9);
    await send(1, 'mapper/hops', await runText(HOPS));
    await repository.putMap('mapper/hops', second);
    await syncBoards(repository.root);
    await rename(join(repository.root, 'maps', 'mapper'), join(repository.root, 'maps', 'new-name'));
    await folder.writeOwner('new-name', 9);
    await syncBoards(repository.root);
    expect(await folder.board(HASH)).toMatchObject({ map: 'new-name/hops', mapVersion: 1, isOpen: false, lists: { '128': { count: 1 } } });

    await folder.writeOwner('mapper', 10);
    await repository.putMap('mapper/hops', HOPS);
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [], problems: [expect.stringMatching(/^mapper\/hops is the same map as new-name\/hops was/)] });
  });

  it('leaves the board of a map that can not be read where it is, also when a copy of that map comes', async () => {
    await send(1, 'mapper/hops', await runText(HOPS));
    await repository.putMap('mapper/hops', { ...HOPS, title: '' });
    await repository.putMap('mapper/copy', HOPS);
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [], notes: [expect.stringContaining('mapper/copy is the same map as mapper/hops')] });
    expect(await folder.board(HASH)).toMatchObject({ map: 'mapper/hops', mapVersion: 1, isOpen: true });
  });

  it('closes the board of a map that was changed and moved while another one can not be read', async () => {
    const second = { ...HOPS, killY: -500 };
    await folder.writeOwner('mapper', 9);
    await send(1, 'mapper/hops', await runText(HOPS));
    await rename(join(repository.root, 'maps', 'mapper'), join(repository.root, 'maps', 'new-name'));
    await folder.writeOwner('new-name', 9);
    await repository.putMap('new-name/hops', second);
    await repository.putMap('new-name/bad', { ...HOPS, title: '' });
    await syncBoards(repository.root);
    expect(await folder.board(HASH)).toMatchObject({ isOpen: false });
    expect(await folder.board(mapHash(layMap(second)))).toMatchObject({ map: 'new-name/hops', mapVersion: 2, isOpen: true });
  });

  it('gives no number while a board with runs of that person can not be read, and the right one after that', async () => {
    const second = { ...HOPS, killY: -500 };
    const hash = mapHash(layMap(second));
    await folder.writeOwner('mapper', 9);
    await folder.writeOwner('other', 10);
    await send(1, 'mapper/hops', await runText(HOPS));
    const file = join(repository.root, 'boards', `${HASH}.json`);
    const text = await readFile(file, 'utf8');
    await writeFile(file, '{');
    await repository.putMap('mapper/hops', second);
    await repository.putMap('other/map', { ...HOPS, killY: -600 });
    expect(await syncBoards(repository.root)).toMatchObject({
      paths: [`boards/${mapHash(layMap({ ...HOPS, killY: -600 }))}.json`],
      problems: [expect.stringContaining(`mapper/hops gets its board when boards/${HASH}.json can be read again`), expect.stringContaining(`${HASH}.json can not be read`)],
    });
    expect(await folder.board(hash)).toBeNull();
    await writeFile(file, text);
    expect(await syncBoards(repository.root)).toMatchObject({ problems: [] });
    expect(await folder.board(hash)).toMatchObject({ mapVersion: 2, isOpen: true });
    expect(await folder.board(HASH)).toMatchObject({ mapVersion: 1, isOpen: false, lists: { '128': { count: 1 } } });
  });

  it('gives another number to a closed board when the open one has it too', async () => {
    const second = { ...HOPS, killY: -500 };
    await send(1, 'mapper/hops', await runText(HOPS));
    await repository.putMap('mapper/hops', second);
    await syncBoards(repository.root);
    await folder.writeBoard({ ...(await boardOf(HASH)), mapVersion: 2 });
    await syncBoards(repository.root);
    expect([(await boardOf(HASH)).mapVersion, (await boardOf(mapHash(layMap(second)))).mapVersion]).toEqual([3, 2]);
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [] });
  });

  it('looks at all runs of a lost board to say whose it is', async () => {
    await folder.writeOwner('mapper', 9);
    await folder.writeOwner('thief', 10);
    await send(1, 'mapper/hops', await runText(HOPS));
    const [run] = await folder.runs(HASH);
    if (run === undefined) throw new Error('There is no run.');
    // From before maps had owners, and the first one that is found.
    await folder.writeRun({ ...run, map: 'hops', print: 'a'.repeat(64) });
    await folder.writeRun({ ...run, user: { id: 2, login: 'b' }, print: 'b'.repeat(64) });
    await folder.deleteBoard(HASH);
    await repository.putMap('mapper/hops', { ...HOPS, killY: -500 });
    await repository.putMap('thief/hops', HOPS);
    expect(await syncBoards(repository.root)).toMatchObject({ problems: [expect.stringMatching(/^thief\/hops is the same map as mapper\/hops was/)] });
    expect(await folder.board(HASH)).toBeNull();
  });

  it('stops at a broken file of an owner, and says which', async () => {
    await folder.writeOwner('mapper', 9);
    await writeFile(join(repository.root, 'owners', 'mapper.json'), '{');
    await expect(syncBoards(repository.root)).rejects.toThrow(/mapper\.json can not be read/);
  });

  it('settles at once when a map is in the old and in the new folder of a person', async () => {
    await folder.writeOwner('mapper', 9);
    await folder.writeOwner('new-name', 9);
    await folder.writeBoard({ ...(await boardOf(HASH)), map: 'mapper/hops', mapVersion: 1 });
    const moved = { ...HOPS, killY: -500 };
    await repository.putMap('new-name/hops', moved);
    await syncBoards(repository.root);
    await folder.writeBoard({ ...(await boardOf(mapHash(layMap(moved)))), mapVersion: 1 });
    await syncBoards(repository.root);
    expect(await syncBoards(repository.root)).toMatchObject({ paths: [] });
    const { boards } = await folder.boards();
    expect(new Set(boards.filter(({ map }) => map.endsWith('/hops')).map(({ mapVersion }) => mapVersion))).toEqual(new Set([1, 2]));
  });

  it('loses no run and mixes nothing up in many changes one after the other', async () => {
    const versions = [HOPS, ...[-500, -600, -700].map((killY) => ({ ...HOPS, killY }))];
    const accepted = await judge(1, 'mapper/hops', await runText(HOPS));
    if (typeof accepted === 'string') throw new Error(accepted);
    let [seed, stored] = [7, 0];
    const pick = <Item>(items: readonly Item[]): Item => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      const item = items[(seed % 997) % items.length];
      if (item === undefined) throw new Error('There is nothing to pick from.');
      return item;
    };
    await folder.writeOwner('mapper', 9);
    await folder.writeOwner('other', 10);
    for (let step = 1; step <= 120; step++) {
      // Now and then a map that can not be read.
      await repository.putMap('mapper/bad', step % 5 === 0 ? { ...HOPS, title: '' } : { ...STEPS, killY: -900 });
      const map = pick(versions);
      await repository.putMap(pick(['mapper/hops', 'mapper/more', 'other/hops']), map);
      await syncBoards(repository.root);
      expect((await syncBoards(repository.root)).paths).toEqual([]);
      const hash = mapHash(layMap(map));
      const board = await folder.board(hash);
      if (board !== null && pick([true, false])) {
        const run = { ...accepted.run, map: board.map, hash, print: step.toString(16).padStart(64, '0') };
        if ((await storeRun(folder, { ...accepted, issue: step, user: { id: 100 + step, login: `p${step}` }, run }, DAY)).kind === 'stored') stored++;
      }
      const { boards } = await folder.boards();
      const open = boards.filter(({ isOpen }) => isOpen).map((each) => each.map);
      expect(new Set(open).size).toBe(open.length);
      expect(new Set(boards.map((each) => `${each.map} ${each.mapVersion}`)).size).toBe(boards.length);
      expect(boards.reduce((sum, each) => sum + each.lists['128'].count, 0)).toBe(stored);
    }
    expect(stored).toBeGreaterThan(20);
  });
});

describe('a run that a maintainer takes away', () => {
  it('is gone from the board and can not come back', async () => {
    const run = await runText(HOPS);
    await send(1, 'mapper/hops', run, 1);
    await send(2, 'mapper/hops', await runText(HOPS, hopping({ wait: 5 })));
    const paths = await takeRunAway(folder, HASH, '128', 1);
    expect(paths).toEqual([`runs/${HASH}/removed.json`, `runs/${HASH}/128/1.json`, `boards/${HASH}.json`]);
    expect(await folder.board(HASH)).toMatchObject({ lists: { '128': { count: 1, runs: [{ user: { id: 2 } }] } } });
    expect(await send(1, 'mapper/hops', run, 1)).toBe('taken-away');
    expect(await send(3, 'mapper/hops', run)).toBe('taken-away');
    expect(await send(1, 'mapper/hops', await runText(HOPS, hopping({ wait: 9 })))).toBeNull();
    expect(await folder.board(HASH)).toMatchObject({ lists: { '128': { count: 2 } } });
  });

  it('has to be there', async () => {
    expect(await takeRunAway(folder, HASH, '128', 1)).toBeNull();
    expect(await takeRunAway(folder, 'b'.repeat(64), '64', 1)).toBeNull();
  });
});
