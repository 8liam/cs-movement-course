/** Everything that is made from the source of the package. `run.ts` lets Vite load it, because Node can not. */
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';
import { BoardFolder } from '../../src/board/board-folder';
import { judgeIssue } from '../../src/board/judge-issue';
import { storeRun } from '../../src/board/store-run';
import { syncBoards } from '../../src/board/sync-boards';
import { emptyMap } from '../../src/lib/map-file/empty-map';
import type { MapFile } from '../../src/lib/map-file/map-file.types';
import { writeMap } from '../../src/lib/map-file/write-map';
import { layMap } from '../../src/lib/map-file/lay-map';
import { mapHash } from '../../src/lib/map-file/map-hash';
import { REPLAY_KEY_PREFIX } from '../../src/lib/storage/storage.config';
import { hopping, issueBody, runText, stepping } from '../../src/lib/testing/board-repository';
import { seededRandom } from '../../src/lib/testing/fuzz';
import { mustRead } from '../../src/lib/testing/map-files';
import { course } from '../../src/vite/vite';
import { GAME_MODULE } from '../../src/vite/vite.config';
import { BOARD_MAP, DAY, KZ_BOARD_MAP, KZ_PEOPLE, KZ_SITE_MAP, LONG_WAIT, PEOPLE, REPOSITORY, SITE_MAP, STAGE_BOARD_MAP, STAGE_PERSON, STAGE_SITE_MAP } from './board.config';

let issues = 0;

function stageMap(): MapFile {
  const map = emptyMap('bhop');
  return { ...map, zones: [...map.zones, { id: 'stage-1', type: 'stage', min: [-64, 0, -376], max: [64, 96, -248], spawn: { at: [0, 0, -312], yaw: 0 } }] };
}

/** What the workflow does with an issue. Gives why it was turned away, or null. */
export async function submit(root: string, user: { readonly id: number; readonly login: string }, map: string, text: string): Promise<string | null> {
  const result = await judgeIssue(root, { issue: { number: ++issues, body: issueBody(map, text), user } }, DAY);
  if (result.kind === 'refused') return result.reason;
  const storing = await storeRun(new BoardFolder(root), result, DAY);
  return storing.kind === 'refused' ? storing.reason : null;
}

/** A copy of a board repository with some people on the board, or a new one with a small map. */
export async function makeBoards(base: string, original: string | null): Promise<string> {
  const root = await mkdtemp(join(base, 'boards-'));
  const file = join(root, 'maps', `${BOARD_MAP}.json`);
  await mkdir(dirname(file), { recursive: true });
  if (original === null) await writeFile(file, writeMap(emptyMap('bhop')));
  else for (const name of ['maps', 'boards']) await cp(join(original, name), join(root, name), { recursive: true });
  await writeFile(join(root, 'maps', `${KZ_BOARD_MAP}.json`), writeMap(emptyMap('kz')));
  await writeFile(join(root, 'maps', `${STAGE_BOARD_MAP}.json`), writeMap(stageMap()));
  await syncBoards(root);
  const staged = await submit(root, STAGE_PERSON, STAGE_BOARD_MAP, await runText(stageMap(), hopping({ wait: 5 })));
  if (staged !== null) throw new Error(`The run with a stage was turned away: ${staged}.`);
  for (const { id, login, isPro } of KZ_PEOPLE) {
    const problem = await submit(root, { id, login }, KZ_BOARD_MAP, await runText(emptyMap('kz'), stepping(!isPro)));
    if (problem !== null) throw new Error(`The run of ${login} was turned away: ${problem}.`);
  }
  const map = mustRead(await readFile(file, 'utf8'));
  for (const { id, login, wait, rest } of PEOPLE) {
    const problem = await submit(root, { id, login }, BOARD_MAP, await runText(map, hopping({ wait, rest })));
    if (problem !== null) throw new Error(`The run of ${login} was turned away: ${problem}.`);
  }
  return root;
}

/** What the browser of somebody holds whose best run is too long for an address: the key in its storage, and the text. */
export async function longRun(boards: string): Promise<{ readonly key: string; readonly value: string; readonly data: string }> {
  const map = mustRead(await readFile(join(boards, 'maps', `${BOARD_MAP}.json`), 'utf8'));
  const hop = hopping({ wait: LONG_WAIT });
  const random = seededRandom(1);
  const data = await runText(map, (live, tick) => {
    hop(live, tick);
    // A hand that trembles, up and down so that the way stays the same.
    live.turn(0, Math.round((random() - 0.5) * 200));
  });
  return { key: REPLAY_KEY_PREFIX + mapHash(layMap(map)), value: JSON.stringify({ savedAt: 1, data }), data };
}

export interface SiteFile {
  readonly type: string;
  readonly body: string | Uint8Array;
}

const TYPES: Readonly<Record<string, string>> = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' };

/** Builds a project with that map, as its owner would, with the board in its settings. */
export async function buildSite(base: string, boards: string): Promise<ReadonlyMap<string, SiteFile>> {
  const root = await mkdtemp(join(base, 'site-'));
  await mkdir(join(root, 'maps'));
  await cp(join(boards, 'maps', `${BOARD_MAP}.json`), join(root, 'maps', `${SITE_MAP}.json`));
  await cp(join(boards, 'maps', `${KZ_BOARD_MAP}.json`), join(root, 'maps', `${KZ_SITE_MAP}.json`));
  await cp(join(boards, 'maps', `${STAGE_BOARD_MAP}.json`), join(root, 'maps', `${STAGE_SITE_MAP}.json`));
  await writeFile(join(root, 'course.config.ts'), `export default { title: 'Board tour', leaderboard: '${REPOSITORY}' };\n`);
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
