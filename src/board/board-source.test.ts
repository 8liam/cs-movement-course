import { describe, expect, it } from 'vitest';
import type { Board, RunFile } from './board-file';
import { fileText } from './board-file';
import { BOARD_LIMITS } from './board-file.config';
import { createBoardSource } from './board-source';
import type { Fetch } from './board-source';
import { FORM_ADDRESS_LIMIT, SOURCE_KEEP_MS } from './board-source.config';
import { makeBoard } from './make-board';

const HASH = 'a'.repeat(64);
const BOARD = makeBoard('mapper/hops', 1, HASH, []);

/** Answers with this, and keeps what it was asked. */
function server(answer: () => Response | Promise<Response>): { readonly ask: Fetch; readonly asked: string[]; readonly options: RequestInit[] } {
  const asked: string[] = [];
  const options: RequestInit[] = [];
  return {
    asked,
    options,
    ask: async (address, option) => {
      asked.push(address);
      options.push(option);
      return answer();
    },
  };
}

function withEntry(entry: Record<string, unknown>): unknown {
  const good = { user: { id: 1, login: 'a' }, ticks: 10, falls: 0, teleports: 0, issue: 1, day: '2026-12-27' };
  return { ...BOARD, lists: { ...BOARD.lists, '64': { count: 1, runs: [{ ...good, ...entry }] } } };
}

describe('a run on GitHub', () => {
  const run: RunFile = {
    version: 1, user: { id: 5, login: 'a' }, issue: 1, order: 1, day: '2026-12-27', map: 'mapper/hops', hash: HASH,
    tickRate: 64, ticks: 10, falls: 0, teleports: 0, print: HASH, data: 'x',
  };

  it.each<readonly [string, Partial<RunFile>, boolean]>([
    ['the one that was asked for', {}, true],
    ['of another person', { user: { id: 6, login: 'b' } }, false],
    ['at another tick rate', { tickRate: 128 }, false],
    ['with a teleport', { teleports: 1 }, false],
    ['in another map', { hash: 'b'.repeat(64) }, false],
  ])('%s', async (_, change, isGood) => {
    const content = { ...run, ...change };
    const source = createBoardSource('some/maps', server(() => new Response(fileText(content))).ask);
    expect(await source.run(HASH, '64', 5)).toEqual(isGood ? { ok: true, value: content } : { ok: false, reason: 'broken' });
  });
});

describe('the boards on GitHub', () => {
  it('are asked for by hash, without anything about the player', async () => {
    const { ask, asked, options } = server(() => new Response(fileText(BOARD)));
    const source = createBoardSource('some/maps', ask);
    expect(await source.board(HASH)).toEqual({ ok: true, value: BOARD });
    await source.run(HASH, '64-teleports', 5);
    expect(asked).toEqual([
      `https://raw.githubusercontent.com/some/maps/main/boards/${HASH}.json`,
      `https://raw.githubusercontent.com/some/maps/main/runs/${HASH}/64-teleports/5.json`,
    ]);
    expect(options[0]).toMatchObject({ credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  });

  it('are kept for five minutes, also when there is none, and asked for again after no answer', async () => {
    let time = 0;
    let [status, body] = [200, fileText(BOARD)];
    const { ask, asked } = server(() => new Response(body, { status }));
    const source = createBoardSource('some/maps', ask, () => time);
    // The second one does not wait for the first.
    await Promise.all([source.board(HASH), source.board(HASH)]);
    await source.board(HASH);
    expect(asked).toHaveLength(1);
    time += SOURCE_KEEP_MS;
    [status, body] = [429, ''];
    expect(await source.board(HASH)).toEqual({ ok: false, reason: 'offline' });
    [status, body] = [404, '404: Not Found'];
    expect(await source.board(HASH)).toEqual({ ok: false, reason: 'missing' });
    expect(await source.board(HASH)).toEqual({ ok: false, reason: 'missing' });
    expect(asked).toHaveLength(3);
  });

  it('are offline when nobody answers', async () => {
    const source = createBoardSource('some/maps', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await source.board(HASH)).toEqual({ ok: false, reason: 'offline' });
  });

  const other: Board = { ...BOARD, hash: 'b'.repeat(64) };
  it.each<readonly [string, unknown]>([
    ['another board', other],
    ['another version', { ...BOARD, version: 2 }],
    ['HTML as a name', withEntry({ user: { id: 1, login: '<img src=x>' } })],
    ['a path as a person', withEntry({ user: { id: '../1', login: 'a' } })],
    ['no time', withEntry({ ticks: 0 })],
    ['a map with a path in it', { ...BOARD, map: '../x' }],
    ['a map with a longer path in it', { ...BOARD, map: 'mapper/deep/x' }],
    ['HTML as the owner of the map', { ...BOARD, map: '<b>/x' }],
    ['no lists', { ...BOARD, lists: {} }],
    ['nothing', null],
  ])('are broken with %s', async (_, content) => {
    const source = createBoardSource('some/maps', server(() => new Response(JSON.stringify(content))).ask);
    expect(await source.board(HASH)).toEqual({ ok: false, reason: 'broken' });
  });

  it('are broken when they are no JSON, or too large, and then are not read to the end', async () => {
    const page = createBoardSource('some/maps', server(() => new Response('<html>')).ask);
    expect(await page.board(HASH)).toEqual({ ok: false, reason: 'broken' });
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => {
        sent += 65_536;
        controller.enqueue(new Uint8Array(65_536).fill(32));
      },
    });
    const source = createBoardSource('some/maps', server(() => new Response(endless)).ask);
    expect(await source.board(HASH)).toEqual({ ok: false, reason: 'broken' });
    expect(sent).toBeLessThan(BOARD_LIMITS.boardFile * 2);
  });

  it('may be from before maps had an owner', async () => {
    const old = { ...BOARD, map: 'hops', isOpen: false };
    const source = createBoardSource('some/maps', server(() => new Response(JSON.stringify(old))).ask);
    expect(await source.board(HASH)).toEqual({ ok: true, value: old });
  });

  it('are asked for again when that is wanted, past the cache of the browser', async () => {
    const { ask, options } = server(() => new Response(fileText(BOARD)));
    const source = createBoardSource('some/maps', ask);
    await source.board(HASH);
    await source.board(HASH, true);
    expect(options.map(({ cache }) => cache)).toEqual(['default', 'no-cache']);
  });

  it.each([
    ['with the run', 'a'.repeat(4000), true],
    ['without a run that is too long for an address', 'a'.repeat(5000), false],
  ])('have a form with the map filled in, %s', (_, run, hasRun) => {
    const form = createBoardSource('some/maps').formFor('mapper/hops', run);
    const address = new URL(form.address);
    expect(form.hasRun).toBe(hasRun);
    expect(form.address.length).toBeLessThanOrEqual(FORM_ADDRESS_LIMIT);
    expect(address.origin + address.pathname).toBe('https://github.com/some/maps/issues/new');
    expect(Object.fromEntries(address.searchParams)).toEqual({ template: 'run.yml', title: 'Run on mapper/hops', map: 'mapper/hops', ...(hasRun ? { run } : {}) });
  });
});
