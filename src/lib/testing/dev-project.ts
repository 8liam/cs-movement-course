import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import type { IncomingHttpHeaders, OutgoingHttpHeaders } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import type { InlineConfig, ViteDevServer } from 'vite';
import { course } from '../../vite/vite';
import { PAGE_SCRIPT } from '../../vite/vite.config';
import { MAPS_FOLDER } from '../map-folder/map-folder.config';
import { JSON_TYPE, MAPS_ENDPOINT, TOKEN_HEADER } from '../map-store/map-store.config';

/** An empty folder of its own for one test, with a second one next to it that nothing may touch. */
export interface TestFolder {
  readonly root: string;
  readonly outside: string;
  remove(): Promise<void>;
}

export async function makeTestFolder(maps: Readonly<Record<string, string>> = {}): Promise<TestFolder> {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'course-')));
  const [root, outside] = [join(base, 'project'), join(base, 'outside')];
  await mkdir(join(root, MAPS_FOLDER), { recursive: true });
  await mkdir(outside);
  for (const [name, text] of Object.entries(maps)) await writeFile(join(root, MAPS_FOLDER, name), text);
  return { root, outside, remove: () => rm(base, { recursive: true, force: true }) };
}

export interface Answer {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

export interface Asking {
  readonly path?: string;
  readonly method?: string;
  /** Left out when the value is undefined. */
  readonly headers?: Readonly<Record<string, string | undefined>>;
  readonly body?: string;
}

export interface DevProject {
  readonly server: ViteDevServer;
  readonly port: number;
  readonly origin: string;
  readonly token: string;
  /** Sends what the page sends, apart from what is asked for. Unlike `fetch` it can lie about any header. */
  ask(asking: Asking): Promise<Answer>;
}

function send(port: number, { path = MAPS_ENDPOINT, method = 'POST', body = '' }: Asking, headers: OutgoingHttpHeaders): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const sent = request({ host: '127.0.0.1', port, path, method, headers }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () =>
        resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks).toString('utf8') }),
      );
    });
    sent.on('error', reject);
    sent.end(body);
  });
}

/** A real development server on a free port. */
export async function serveProject(root: string, server: InlineConfig['server'] = {}): Promise<DevProject> {
  const vite = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    // The packages of a page are not in the folder of a test.
    plugins: [course(), { name: 'no-packages', configResolved: ({ optimizeDeps }) => void (optimizeDeps.include = []) }],
    server: { host: '127.0.0.1', port: 0, ...server },
  });
  await vite.listen();
  const address = vite.httpServer?.address();
  if (typeof address !== 'object' || address === null) throw new Error('The server has no port.');
  const { port } = address;
  const origin = `http://127.0.0.1:${port}`;
  const script = await vite.pluginContainer.load(PAGE_SCRIPT);
  const code = typeof script === 'object' && script !== null ? script.code : (script ?? '');
  const token = /token: "(?<token>[^"]+)"/.exec(code)?.groups?.['token'] ?? '';
  return {
    server: vite,
    port,
    origin,
    token,
    ask: (asking) => {
      const headers = { host: `127.0.0.1:${port}`, origin, 'content-type': JSON_TYPE, [TOKEN_HEADER]: token, ...asking.headers };
      return send(port, asking, Object.fromEntries(Object.entries(headers).filter(([, value]) => value !== undefined)));
    },
  };
}
