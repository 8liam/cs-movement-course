/** Everything that is made from the source of the package. `run.ts` lets Vite load it, because Node can not. */
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { syncBoards } from '../../src/board/sync-boards';
import { emptyMap } from '../../src/lib/map-file/empty-map';
import { writeMap } from '../../src/lib/map-file/write-map';
import { runText, stepping } from '../../src/lib/testing/board-repository';
import { course } from '../../src/vite/vite';
import { GAME_MODULE } from '../../src/vite/vite.config';
import { submit } from '../board/prepare';
import { HOLDER, QUIET_MAP, REPOSITORY, RUN_MAPS, SITE_TITLE, STEPS_MAP, STEPS_PEOPLE } from './viewer.config';

const FIXTURES = resolve(import.meta.dirname, '../../fixtures');
const OWNER = 'tour';

export async function fixtureRun(id: string): Promise<string> {
  const file: unknown = JSON.parse(await readFile(join(FIXTURES, 'runs', `${id}.replay.json`), 'utf8'));
  if (typeof file !== 'object' || file === null || !('data' in file) || typeof file.data !== 'string') throw new Error(`The run of ${id} has no data.`);
  return file.data;
}

/** A board repository with the maps of the tour and the runs of `fixtures`. */
export async function makeBoards(base: string): Promise<string> {
  const root = await mkdtemp(join(base, 'boards-'));
  const folder = join(root, 'maps', OWNER);
  await mkdir(folder, { recursive: true });
  for (const id of [...RUN_MAPS, QUIET_MAP]) await writeFile(join(folder, `${id}.json`), await readFile(join(FIXTURES, 'maps', `${id}.json`), 'utf8'));
  await writeFile(join(folder, `${STEPS_MAP}.json`), writeMap(emptyMap('kz')));
  await syncBoards(root);
  const send = async (user: { readonly id: number; readonly login: string }, id: string, text: string): Promise<void> => {
    const problem = await submit(root, user, `${OWNER}/${id}`, text);
    if (problem !== null) throw new Error(`The run of ${user.login} on ${id} was turned away: ${problem}.`);
  };
  for (const id of RUN_MAPS) await send(HOLDER, id, await fixtureRun(id));
  for (const { isPro, ...user } of STEPS_PEOPLE) await send(user, STEPS_MAP, await runText(emptyMap('kz'), stepping(!isPro)));
  return root;
}

const TYPES: Readonly<Record<string, string>> = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' };

export interface SiteFile {
  readonly type: string;
  readonly body: string | Uint8Array;
}

/** Builds a project with these maps, as its owner would. */
export async function buildSite(base: string, boards: string, maps: readonly string[]): Promise<ReadonlyMap<string, SiteFile>> {
  const root = await mkdtemp(join(base, 'site-'));
  await mkdir(join(root, 'maps'));
  for (const id of maps) await writeFile(join(root, 'maps', `${id}.json`), await readFile(join(boards, 'maps', OWNER, `${id}.json`), 'utf8'));
  await writeFile(join(root, 'course.config.ts'), `export default { title: '${SITE_TITLE}', leaderboard: '${REPOSITORY}' };\n`);
  const result = await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [course()],
    resolve: { alias: { [GAME_MODULE]: resolve('src/page/page.ts') } },
    build: { write: false },
  });
  if (!('output' in result)) throw new Error('Vite built something else than one site.');
  return new Map(
    result.output.map((file) => [
      `/${file.fileName}`,
      { type: TYPES[file.fileName.split('.').at(-1) ?? ''] ?? 'application/octet-stream', body: file.type === 'chunk' ? file.code : file.source },
    ]),
  );
}
