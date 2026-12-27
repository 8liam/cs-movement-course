import { rm, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { build } from 'vite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { writeMap } from '../lib/map-file/write-map';
import { MAPS_ENDPOINT, STORE_EVENTS, TOKEN_HEADER } from '../lib/map-store/map-store.config';
import { makeTestFolder } from '../lib/testing/dev-project';
import type { TestFolder } from '../lib/testing/dev-project';
import { mapWith } from '../lib/testing/map-files';
import { course } from './vite';
import { CHECK_MODULE, EDITOR_MODULE, GAME_MODULE, WORKSHOP_MODULE } from './vite.config';

const SOURCE = resolve('src');
/** What only the page of the development server may have. */
const EDITING = /^(?:workshop|editor|vite|cli|components\/editor|lib\/(?:editor|editor-view|map-store|map-folder))\//;
/** Texts that stay in the code when it is made small. */
const TRACES = [MAPS_ENDPOINT, TOKEN_HEADER, ...Object.values(STORE_EVENTS), WORKSHOP_MODULE, EDITOR_MODULE, CHECK_MODULE];

let folder: TestFolder;

beforeEach(async () => {
  folder = await makeTestFolder({ 'first.json': writeMap(mapWith({ title: 'First' })) });
});

afterEach(() => folder.remove());

async function buildProject(): Promise<{ readonly files: ReadonlyMap<string, string>; readonly modules: readonly string[] }> {
  const result = await build({
    root: folder.root,
    configFile: false,
    logLevel: 'silent',
    plugins: [course()],
    resolve: { alias: { [GAME_MODULE]: resolve('src/page/page.ts') } },
    build: { write: false },
  });
  if (!('output' in result)) throw new Error('Vite built something else than one site.');
  const files = new Map(result.output.map((file) => [file.fileName, file.type === 'chunk' ? file.code : String(file.source)]));
  const modules = result.output.flatMap((file) => (file.type === 'chunk' ? file.moduleIds : []));
  return { files, modules: modules.map((id) => relative(SOURCE, id).replaceAll('\\', '/')) };
}

it('has the game and nothing of the editor', async () => {
  const { files, modules } = await buildProject();
  expect(modules).toContain('client/client.ts');
  expect(modules.filter((id) => EDITING.test(id))).toEqual([]);
  const text = [...files.values()].join('\n');
  expect(text).toContain('First');
  for (const trace of TRACES) expect(text).not.toContain(trace);
});

it('puts each map into a file of its own, and the title on the page', async () => {
  await writeFile(join(folder.root, 'maps', 'second.json'), writeMap(mapWith({ title: 'Second' })));
  await writeFile(join(folder.root, 'course.config.ts'), 'export default { title: "A <b> & \\"c\\"" };\n');
  const { files } = await buildProject();
  const names = [...files.keys()];
  expect(names.filter((name) => /assets\/(?:first|second)-[^/]+\.js$/.test(name))).toHaveLength(2);
  expect(files.get('index.html')).toContain('<title>A &lt;b&gt; &amp; &quot;c&quot;</title>');
});

async function codeWith(config: string): Promise<string> {
  await writeFile(join(folder.root, 'course.config.ts'), `export default ${config};\n`);
  return [...(await buildProject()).files.values()].join('\n');
}

it('has the leaderboard of the settings, or none', async () => {
  expect(await codeWith('{ title: "A", leaderboard: "someone/their-maps" }')).toContain('someone/their-maps');
  const text = await codeWith('{ title: "A", leaderboard: false }');
  expect(text).not.toContain('someone/their-maps');
  expect(text).not.toContain('cs-movement-maps');
});

it('uses the page of the owner when there is one', async () => {
  await writeFile(join(folder.root, 'index.html'), '<p>Mine</p><script type="module" src="/@cs-movement-course/page.js"></script>');
  const { files, modules } = await buildProject();
  expect(files.get('index.html')).toContain('Mine');
  expect(modules).toContain('client/client.ts');
});

it('builds nothing from a broken map or settings, and says why', async () => {
  await writeFile(join(folder.root, 'maps', 'second.json'), writeMap(mapWith()).replace('"block"', '"blok"'));
  await expect(buildProject()).rejects.toThrow(/maps\/second\.json cannot be used:[^]*floor[^]*blok/);
  await rm(join(folder.root, 'maps', 'second.json'));
  await writeFile(join(folder.root, 'course.config.ts'), 'export default { titel: "x" };\n');
  await expect(buildProject()).rejects.toThrow(/course\.config\.ts cannot be used:[^]*"titel" does not belong here/);
});

it('builds nothing without a map', async () => {
  await rm(join(folder.root, 'maps', 'first.json'));
  await expect(buildProject()).rejects.toThrow('There is no map');
});
