/**
 * Writes maps of Counter-Strike: Source, in the VMF format of the Hammer editor, as map files into `fixtures/imported`.
 *
 * node tools/vmf/run.ts <folder of maps> [id of a map]...
 *
 * `vmf.config.ts` says which maps there are. The folder is a copy of https://github.com/pietervanheijningen/bhop-maps.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { bundleCheck } from '../../src/lib/testing/check-bundle.ts';
import { IMPORTS, MAPS_FOLDER, MAP_ENDING, USAGE, VMF_ENDING } from './vmf.config.ts';

const [source, ...wanted] = process.argv.slice(2);
if (source === undefined) throw new Error(USAGE);
const unknown = wanted.filter((id) => !IMPORTS.some((plan) => plan.id === id));
if (unknown.length > 0) throw new Error(`There is no plan for ${unknown.join(', ')}.`);

const bundle = await bundleCheck({ convert: resolve(import.meta.dirname, 'convert.ts') });
try {
  const { convertVmf }: typeof import('./convert.ts') = await import(bundle.urlOf('convert').href);
  const folder = resolve(import.meta.dirname, '../..', MAPS_FOLDER);
  await mkdir(folder, { recursive: true });
  for (const plan of IMPORTS.filter(({ id }) => wanted.length === 0 || wanted.includes(id))) {
    try {
      const { text, notes } = convertVmf(await readFile(join(source, plan.source, `${plan.source}${VMF_ENDING}`), 'utf8'), plan);
      await writeFile(join(folder, `${plan.id}${MAP_ENDING}`), text);
      console.log(`ok  ${plan.id}  ${Math.round(text.length / 1000)} KB${notes.map((note) => `\n    ${note}`).join('')}`);
    } catch (error) {
      console.log(`--  ${plan.id}  ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
} finally {
  await bundle.remove();
}
