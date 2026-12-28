import { existsSync } from 'node:fs';
import { appendFile, link, mkdir, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { LIMITS } from '../lib/map-file/map-file.config';
import { writeMap } from '../lib/map-file/write-map';
import { createHttpMapStore } from '../lib/map-store/http-map-store';
import type { HttpMapStore, Push } from '../lib/map-store/http-map-store';
import { MAPS_ENDPOINT, REQUEST_LIMIT, STORE_EVENTS, TOKEN_HEADER } from '../lib/map-store/map-store.config';
import { makeTestFolder, serveProject } from '../lib/testing/dev-project';
import type { DevProject, TestFolder } from '../lib/testing/dev-project';
import { mapWith } from '../lib/testing/map-files';
import { refusalOf } from './guard';
import { PAGE_SCRIPT } from './vite.config';

const FIRST = writeMap(mapWith({ title: 'First' }));
const SECOND = writeMap(mapWith({ title: 'Second' }));
const SECRET = 'not for anyone';
const LIST = JSON.stringify({ do: 'list' });
const NOBODY: Push = { on: () => undefined, off: () => undefined };

let folder: TestFolder;
let project: DevProject;
let store: HttpMapStore;

const inMaps = (...names: string[]): string => join(folder.root, 'maps', ...names);

/** The real client. Node sends no Origin by itself, a browser does. */
function clientOf({ origin, token }: DevProject, push = NOBODY): HttpMapStore {
  return createHttpMapStore({ origin, token, push });
}

async function start(server: Parameters<typeof serveProject>[1] = {}): Promise<void> {
  project = await serveProject(folder.root, server);
  store = clientOf(project);
}

async function revisionOf(id: string): Promise<string> {
  const loaded = await store.load(id);
  if (!loaded.ok) throw new Error(`${id} could not be loaded: ${loaded.reason}`);
  return loaded.value.revision;
}

const nodeFetch = globalThis.fetch;

beforeEach(async () => {
  globalThis.fetch = (input, init) => nodeFetch(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), origin: project.origin } });
  folder = await makeTestFolder({ 'first.json': FIRST });
  await writeFile(join(folder.outside, 'secret.json'), SECRET);
  await start();
});

afterEach(async () => {
  globalThis.fetch = nodeFetch;
  await project.server.close();
  await folder.remove();
});

describe('who may ask', () => {
  it('answers its own page', async () => {
    const { status, body } = await project.ask({ body: LIST });
    expect(status).toBe(200);
    expect(body).toContain('"first"');
  });

  it.each([
    ['no token', { [TOKEN_HEADER]: undefined }, 403],
    ['a wrong token', { [TOKEN_HEADER]: 'x'.repeat(43) }, 403],
    ['no origin', { origin: undefined }, 403],
    ['the origin of another site', { origin: 'https://evil.example' }, 403],
    ['an origin that only begins like ours', { origin: 'http://127.0.0.1.evil.example' }, 403],
    ['a null origin, as from a sandboxed frame', { origin: 'null' }, 403],
    ['another port on this computer', { origin: 'http://127.0.0.1:1' }, 403],
    ['a form', { 'content-type': 'application/x-www-form-urlencoded' }, 415],
    ['plain text, which needs no permission from the browser', { 'content-type': 'text/plain' }, 415],
    ['no type', { 'content-type': undefined }, 415],
  ])('refuses %s', async (_name, headers, status) => {
    const answer = await project.ask({ body: LIST, headers });
    expect(answer.status).toBe(status);
    expect(answer.body).not.toContain('first');
  });

  it('refuses https where the server speaks http', async () => {
    const answer = await project.ask({ body: LIST, headers: { origin: project.origin.replace('http:', 'https:') } });
    expect(answer.status).toBe(403);
  });

  it('gives no other site the permission to ask', async () => {
    const { headers } = await project.ask({
      method: 'OPTIONS',
      headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' },
    });
    expect(headers['access-control-allow-origin']).toBeUndefined();
  });

  it('keeps the page, and the token in it, from other servers on this computer', async () => {
    for (const path of ['/', PAGE_SCRIPT]) {
      const { headers } = await project.ask({ method: 'GET', path, headers: { origin: 'http://localhost:1' } });
      expect(headers['access-control-allow-origin']).toBeUndefined();
    }
  });

  it.each(['GET', 'PUT', 'DELETE'])('refuses %s', async (method) => {
    expect((await project.ask({ method })).status).toBe(405);
  });

  it('refuses a foreign name that was pointed at this computer', async () => {
    const rebound = { host: `evil.example:${project.port}`, origin: `http://evil.example:${project.port}` };
    expect((await project.ask({ body: LIST, headers: rebound })).status).toBe(403);
  });

  it.each(['', 'localhost@evil.example', 'localhost/', '127.0.0.1.evil.example', 'localhost.evil.example'])('refuses the host "%s"', async (host) => {
    expect((await project.ask({ body: LIST, headers: { host, origin: `http://${host}` } })).status).toBeGreaterThanOrEqual(400);
  });

  it('refuses a foreign name also when Vite allows all of them', async () => {
    await project.server.close();
    await start({ allowedHosts: true });
    const rebound = { host: `evil.example:${project.port}`, origin: `http://evil.example:${project.port}` };
    const answer = await project.ask({ body: LIST, headers: rebound });
    expect(answer.status).toBe(403);
    expect(answer.body).toContain('allowedHosts');
    expect((await project.ask({ body: LIST })).status).toBe(200);
  });

  it('answers a name that the owner allows, also behind a proxy with https', async () => {
    await project.server.close();
    await start({ allowedHosts: ['.home.example'] });
    const ask = async (host: string, origin: string): Promise<number> => (await project.ask({ body: LIST, headers: { host, origin } })).status;
    expect(await ask('pc.home.example', 'https://pc.home.example')).toBe(200);
    expect(await ask('pc.home.example:81', 'http://pc.home.example:81')).toBe(200);
    expect(await ask('pc.home.example', 'https://evil.example')).toBe(403);
    expect(await ask('nothome.example', 'https://nothome.example')).toBe(403);
  });

  it('refuses another computer', async () => {
    const outer = Object.values(networkInterfaces()).flat().find((entry) => entry?.family === 'IPv4' && !entry.internal)?.address;
    const headers = { host: 'localhost', origin: 'http://localhost', [TOKEN_HEADER]: 't', 'content-type': 'application/json' };
    const from = (remoteAddress: string): unknown => {
      const socket = new Socket();
      Object.defineProperty(socket, 'remoteAddress', { value: remoteAddress });
      return refusalOf(Object.assign(new IncomingMessage(socket), { headers, method: 'POST' }), { token: 't', allowedHosts: [] });
    };
    expect(from('192.168.1.7')).toMatchObject({ status: 403 });
    expect(from('::ffff:10.0.0.1')).toMatchObject({ status: 403 });
    expect(from('fe80::1')).toMatchObject({ status: 403 });
    expect(from('::ffff:127.0.0.1')).toBeNull();
    expect(from('::1')).toBeNull();
    if (outer === undefined) return;

    // The same over a real connection, for a server that is open to the network.
    await project.server.close();
    await start({ host: '0.0.0.0' });
    const { origin, token } = project;
    const response = await nodeFetch(`http://${outer}:${project.port}${MAPS_ENDPOINT}`, {
      method: 'POST',
      body: LIST,
      headers: { origin, 'content-type': 'application/json', [TOKEN_HEADER]: token },
    });
    expect(response.status).toBe(403);
  });

  it('has another token after each start', async () => {
    const { token } = project;
    expect(token.length).toBeGreaterThan(40);
    await project.server.close();
    await start();
    expect(project.token).not.toBe(token);
  });
});

describe('what may be asked for', () => {
  const BAD_IDS = [
    '', '.', '..', '../outside/secret', '..\\outside\\secret', '/etc/passwd', 'C:\\secret', 'a/b', 'a\\b', 'first.json', 'First', 'first ',
    '%2e%2e%2foutside%2fsecret', '.trash', 'first\0', 'hub', 'x'.repeat(65), 'con', 'nul', 'com1', 'lpt9', 'ｆirst',
  ];

  it.each(BAD_IDS)('refuses the id %j everywhere', async (id) => {
    const revision = await revisionOf('first');
    const results = [
      await store.load(id),
      await store.save(id, FIRST, null),
      await store.save(id, FIRST, revision),
      await store.rename(id, 'other', revision),
      await store.rename('first', id, revision),
      await store.remove(id, revision),
    ];
    for (const result of results) expect(result).toMatchObject({ ok: false, reason: 'refused' });
    expect(await readdir(inMaps())).toEqual(['first.json']);
    expect(await readdir(folder.outside)).toEqual(['secret.json']);
  });

  it.each(['', '{', 'null', '[]', '{"do":"run"}', '{"do":"load"}', '{"do":"load","id":["first"]}', '{"do":"list","more":1}'])(
    'refuses the request %j',
    async (body) => {
      expect((await project.ask({ body })).status).toBe(400);
    },
  );

  it('refuses a request that is too long, and lives on', async () => {
    expect((await project.ask({ body: `"${'x'.repeat(REQUEST_LIMIT)}"` })).status).toBe(413);
    expect((await project.ask({ body: LIST })).status).toBe(200);
    expect(await store.save('large', ' '.repeat(REQUEST_LIMIT), null)).toMatchObject({ ok: false, reason: 'refused' });
  });

  it('takes a map of the largest size, and none above it', async () => {
    const bytes = LIMITS.file - Buffer.byteLength(FIRST);
    // Line breaks take twice their size in a request.
    expect(await store.save('large', FIRST + '\n'.repeat(bytes), null)).toMatchObject({ ok: true });
    expect(await store.save('larger', FIRST + '\n'.repeat(bytes + 1), null)).toMatchObject({ ok: false, reason: 'refused' });
    expect(existsSync(inMaps('larger.json'))).toBe(false);
  });

  it('refuses what is no valid map, says why, and leaves the file alone', async () => {
    const revision = await revisionOf('first');
    const result = await store.save('first', FIRST.replace('"bhop"', '"fly"'), revision);
    expect(result).toMatchObject({ ok: false, reason: 'refused', messages: [expect.stringContaining('mode')] });
    expect(await store.save('first', 'process.exit()', revision)).toMatchObject({ ok: false, reason: 'refused' });
    expect(await readFile(inMaps('first.json'), 'utf8')).toBe(FIRST);
  });
});

describe('links', () => {
  it('does not go through a file that is a link', async () => {
    const secret = join(folder.outside, 'secret.json');
    await symlink(secret, inMaps('link.json'));
    await symlink(join(folder.outside, 'new.json'), inMaps('dangling.json'));
    const revision = await revisionOf('first');
    for (const id of ['link', 'dangling']) {
      const results = [await store.load(id), await store.save(id, SECOND, null), await store.save(id, SECOND, revision), await store.rename(id, 'other', revision), await store.rename('first', id, revision), await store.remove(id, revision)];
      for (const result of results) expect(result).toMatchObject({ ok: false, reason: 'refused' });
    }
    expect(await store.list()).toMatchObject({ ok: true, value: [{ id: 'first' }] });
    expect(await readFile(secret, 'utf8')).toBe(SECRET);
    expect(await readdir(folder.outside)).toEqual(['secret.json']);
  });

  it('does not go through a folder that is a link', async () => {
    const revision = await revisionOf('first');
    await rename(inMaps(), join(folder.outside, 'maps'));
    // On Windows the name is free only when the server has let go of the old folder.
    await vi.waitFor(() => symlink(join(folder.outside, 'maps'), inMaps(), 'junction'), { timeout: 5000 });
    const results = [await store.list(), await store.load('first'), await store.save('first', SECOND, revision), await store.save('new', SECOND, null), await store.rename('first', 'new', revision), await store.remove('first', revision)];
    for (const result of results) expect(result).toMatchObject({ ok: false, reason: 'refused' });
    expect(await readdir(join(folder.outside, 'maps'))).toEqual(['first.json']);
    expect(await readFile(join(folder.outside, 'maps', 'first.json'), 'utf8')).toBe(FIRST);
  });

  it('does not move a removed map through a link', async () => {
    await symlink(folder.outside, inMaps('.trash'), 'junction');
    expect(await store.remove('first', await revisionOf('first'))).toMatchObject({ ok: false, reason: 'refused' });
    expect(await readdir(folder.outside)).toEqual(['secret.json']);
    expect(existsSync(inMaps('first.json'))).toBe(true);
  });

  it('does not write into the other name of a file', async () => {
    await link(inMaps('first.json'), join(folder.outside, 'same.json'));
    expect(await store.save('first', SECOND, await revisionOf('first'))).toMatchObject({ ok: true });
    expect(await readFile(join(folder.outside, 'same.json'), 'utf8')).toBe(FIRST);
  });

  it('refuses a folder with the name of a map', async () => {
    await mkdir(inMaps('folder.json'));
    expect(await store.load('folder')).toMatchObject({ ok: false, reason: 'refused' });
    expect(await store.save('folder', FIRST, null)).toMatchObject({ ok: false, reason: 'refused' });
  });
});

describe('keeping maps', () => {
  it('saves, renames and removes, and leaves no other files', async () => {
    const saved = await store.save('second', SECOND, null);
    expect(saved).toEqual({ ok: true, value: { id: 'second', revision: await revisionOf('second') } });
    expect(await readFile(inMaps('second.json'), 'utf8')).toBe(SECOND);
    expect(await store.save('second', FIRST, null)).toEqual({ ok: false, reason: 'exists' });
    expect(await store.rename('second', 'first', await revisionOf('second'))).toEqual({ ok: false, reason: 'exists' });
    expect(await store.rename('second', 'third', await revisionOf('second'))).toMatchObject({ ok: true, value: { id: 'third' } });
    expect(await store.remove('third', await revisionOf('third'))).toEqual({ ok: true, value: null });
    expect((await readdir(inMaps())).toSorted()).toEqual(['.trash', 'first.json']);
    const [trashed = ''] = await readdir(inMaps('.trash'));
    expect(trashed).toMatch(/^third\.\d{4}-\d\d-\d\dT[\d-]+Z\.[0-9a-f]{8}\.json$/);
    expect(await readFile(inMaps('.trash', trashed), 'utf8')).toBe(SECOND);
  });

  it('never writes over a change it was not told of', async () => {
    const old = await revisionOf('first');
    await writeFile(inMaps('first.json'), SECOND);
    const current = { id: 'first', text: SECOND, revision: await revisionOf('first') };
    for (const result of [await store.save('first', FIRST, old), await store.rename('first', 'other', old), await store.remove('first', old)]) {
      expect(result).toEqual({ ok: false, reason: 'changed', current });
    }
    expect(await readFile(inMaps('first.json'), 'utf8')).toBe(SECOND);
    await rm(inMaps('first.json'));
    expect(await store.save('first', FIRST, old)).toEqual({ ok: false, reason: 'changed', current: null });
    expect(await store.load('first')).toEqual({ ok: false, reason: 'changed', current: null });
    expect(existsSync(inMaps('first.json'))).toBe(false);
  });

  it('lets one of many savings at once through', async () => {
    const base = await revisionOf('first');
    const texts = Array.from({ length: 20 }, (_, index) => writeMap(mapWith({ title: `Number ${index}` })));
    const results = await Promise.all(texts.map((text) => store.save('first', text, base)));
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok && result.reason === 'changed')).toHaveLength(19);
    const news = await Promise.all(texts.map((text) => store.save('fresh', text, null)));
    expect(news.filter(({ ok }) => ok)).toHaveLength(1);
    expect((await readdir(inMaps())).toSorted()).toEqual(['first.json', 'fresh.json']);
  });

  it('shows a reader the old map or the new one, and nothing between', async () => {
    const texts = [FIRST, FIRST + '\n'.repeat(500_000)];
    const saving = new AbortController();
    const seen = new Set<string>();
    const reader = (async () => {
      while (!saving.signal.aborted) seen.add(await readFile(inMaps('first.json'), 'utf8'));
    })();
    for (let round = 0; round < 20; round++) await store.save('first', texts[(round + 1) % 2] ?? '', await revisionOf('first'));
    saving.abort();
    await reader;
    expect([...seen].every((text) => texts.includes(text))).toBe(true);
  });

  it('says that nobody is there', async () => {
    await project.server.close();
    expect(await store.list()).toEqual({ ok: false, reason: 'offline' });
  });

  it('says what is wrong with the files', async () => {
    await writeFile(inMaps('My Map.json'), FIRST);
    await writeFile(inMaps('broken.json'), FIRST.slice(0, -10));
    expect(await store.problems()).toEqual({
      ok: true,
      value: [
        { file: 'maps/broken.json', messages: [expect.stringContaining('not valid JSON')] },
        { file: 'maps/My Map.json', messages: [expect.stringContaining('another name')] },
      ],
    });
  });
});

const pushedSchema = z.object({ type: z.literal('custom'), event: z.string(), data: z.unknown() });

/** Listens as the page does, over the websocket of the server. */
async function listen({ port, server }: DevProject): Promise<{ push: Push; close: () => void }> {
  const callbacks = new Map<string, (data: unknown) => void>();
  const socket = new WebSocket(`ws://127.0.0.1:${port}/?token=${server.config.webSocketToken}`, 'vite-hmr');
  socket.addEventListener('message', ({ data }) => {
    const message = pushedSchema.safeParse(JSON.parse(String(data))).data;
    if (message !== undefined) callbacks.get(message.event)?.(message.data);
  });
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
  return {
    push: { on: (event, callback) => void callbacks.set(event, callback), off: (event) => void callbacks.delete(event) },
    close: () => socket.close(),
  };
}

describe('telling the pages', () => {
  it('tells of a change on the disk, and of what another page did, but not of its own', async () => {
    const { push, close } = await listen(project);
    const own = clientOf(project, push);
    const heard: string[] = [];
    let settled = 0;
    push.on(STORE_EVENTS.problems, () => settled++);
    const stop = own.watch((id) => heard.push(id));

    await own.save('own', FIRST, null);
    // Long enough for the watcher of the disk to have seen it as well.
    await expect.poll(() => settled, { timeout: 5000 }).toBeGreaterThan(0);
    expect(heard).toEqual([]);

    await store.save('other', FIRST, null);
    await expect.poll(() => heard, { timeout: 5000 }).toEqual(['other']);

    await writeFile(inMaps('disk.json'), FIRST);
    await expect.poll(() => heard, { timeout: 5000 }).toEqual(['other', 'disk']);
    await appendFile(inMaps('disk.json'), '\n');
    await expect.poll(() => heard, { timeout: 5000 }).toEqual(['other', 'disk', 'disk']);
    await rm(inMaps('disk.json'));
    await expect.poll(() => heard, { timeout: 5000 }).toHaveLength(4);

    stop();
    await store.save('later', FIRST, null);
    expect(heard).toHaveLength(4);
    close();
  });
});
