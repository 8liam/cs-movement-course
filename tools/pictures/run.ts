/**
 * Draws a JPEG of 1200 x 630 for maps: a view of the map with its title, its mode and who made it.
 *
 * node tools/pictures/run.ts <folder of maps> <folder for pictures> [name of a map]...
 *
 * `8liam/first-hops` is the file `8liam/first-hops.json` in the first folder, and becomes `8liam/first-hops.jpg` in the
 * second one. Without names it draws all maps. One that can not be drawn does not stop the others, but the end is an
 * error. PICTURE_BROWSER=chrome takes the Chrome that is installed.
 *
 * The maps may come from strangers. A browser draws them, on a page that can reach nothing.
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';
import { build } from 'vite';
import { launch } from '../browsers/launch.ts';
import { BROWSER_ARGS, CHANNEL_VARIABLE, DRAW_TIMEOUT, MAP_ENDING, PAGE, PICTURE_ENDING, SITE, USAGE } from './pictures.config.ts';

interface PageFile {
  readonly type: string;
  readonly body: string | Buffer;
}

const TYPES: Readonly<Record<string, string>> = { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' };

async function buildPage(): Promise<ReadonlyMap<string, PageFile>> {
  const result = await build({
    root: import.meta.dirname,
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      rolldownOptions: { input: join(import.meta.dirname, 'page.ts'), output: { entryFileNames: 'page.js', assetFileNames: 'page[extname]' } },
    },
  });
  if (!('output' in result)) throw new Error('Vite built something else than one page.');
  return new Map([
    ['/', { type: 'text/html', body: PAGE }],
    ...result.output.map((file): [string, PageFile] => [
      `/${file.fileName}`,
      { type: TYPES[file.fileName.split('.').at(-1) ?? ''] ?? 'application/octet-stream', body: file.type === 'chunk' ? file.code : Buffer.from(file.source) },
    ]),
  ]);
}

async function openPage(browser: Browser, files: ReadonlyMap<string, PageFile>): Promise<Page> {
  const page = await browser.newPage();
  page.setDefaultTimeout(DRAW_TIMEOUT);
  await page.route(/.*/, async (route) => {
    const url = new URL(route.request().url());
    const file = url.origin === SITE ? files.get(url.pathname) : undefined;
    await (file === undefined ? route.abort() : route.fulfill({ contentType: file.type, body: file.body }));
  });
  await page.goto(SITE);
  await page.waitForFunction("typeof window.draw === 'function'");
  return page;
}

async function drawMap(browser: Browser, files: ReadonlyMap<string, PageFile>, text: string, owner: string): Promise<Buffer> {
  // A page of its own, so that a map that breaks it breaks nothing else.
  const page = await openPage(browser, files);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const drawn: Promise<unknown> = page.evaluate(`window.draw(${JSON.stringify(text)}, ${JSON.stringify(owner)})`);
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`It took more than ${DRAW_TIMEOUT / 1000} seconds.`)), DRAW_TIMEOUT);
    });
    const picture = await Promise.race([drawn, late]);
    if (typeof picture !== 'string') throw new Error('The page gave no picture.');
    return Buffer.from(picture, 'base64');
  } finally {
    clearTimeout(timer);
    await page.close();
  }
}

/** One line, so that nothing in a map can start a line of its own in the log of a workflow. */
function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split(/[\r\n]/, 1)[0] ?? '';
}

async function namesIn(folder: string): Promise<readonly string[]> {
  const files = await readdir(folder, { recursive: true });
  return files.filter((file) => file.endsWith(MAP_ENDING)).map((file) => file.slice(0, -MAP_ENDING.length).replaceAll('\\', '/')).toSorted();
}

const [mapsFolder, picturesFolder, ...wanted] = process.argv.slice(2);
if (mapsFolder === undefined || picturesFolder === undefined) throw new Error(USAGE);
const maps = resolve(mapsFolder);
const pictures = resolve(picturesFolder);
const names = wanted.length > 0 ? wanted : await namesIn(maps);
const files = await buildPage();
const browser = await launch(chromium, BROWSER_ARGS, process.env[CHANNEL_VARIABLE]);
try {
  for (const name of names) {
    try {
      const owner = name.includes('/') ? name.slice(0, name.indexOf('/')) : '';
      const picture = await drawMap(browser, files, await readFile(join(maps, `${name}${MAP_ENDING}`), 'utf8'), owner);
      const file = join(pictures, `${name}${PICTURE_ENDING}`);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, picture);
      console.log(`ok  ${name}  ${Math.round(picture.length / 1000)} KB`);
    } catch (error) {
      console.log(`--  ${name}  ${firstLine(error)}`);
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
}
