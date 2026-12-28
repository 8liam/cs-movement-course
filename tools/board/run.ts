/**
 * Builds a site with a leaderboard and uses it in a real browser: looks at the board, watches a run, races one,
 * plays, and sends the run. The board comes from a folder, GitHub is never asked, and the form is not opened.
 * What Submit put into the clipboard then goes through the same check as an issue.
 *
 * node tools/board/run.ts [folder of a board repository] [folder for pictures]
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import type { BrowserContext, Page } from 'playwright-core';
import { createServer, createServerModuleRunner } from 'vite';
import { launch } from '../browsers/launch.ts';
import { BOARD_MAP, BROWSER_ARGS, CHANNEL, GHOST_AHEAD, GITHUB, JUMP_AFTER, PAGE_TIMEOUT, PLAYER, RAW, REPOSITORY, RUN_TIMEOUT, SHOTS_FOLDER, SITE, VIEW } from './board.config.ts';

const [original, pictures = join(tmpdir(), SHOTS_FOLDER)] = process.argv.slice(2);
const shots = resolve(pictures);
const startedAt = performance.now();

function done(what: string): void {
  console.log(`ok  ${((performance.now() - startedAt) / 1000).toFixed(1).padStart(5)} s  ${what}`);
}

/** How GitHub answers: with the files, with nothing, or not at all. */
type Weather = 'good' | 'empty' | 'offline' | 'hostile';

async function openSite(context: BrowserContext): Promise<{ readonly page: Page; readonly errors: readonly string[] }> {
  const page = await context.newPage();
  page.setDefaultTimeout(PAGE_TIMEOUT);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${SITE}/`);
  await page.locator('.play').waitFor();
  return { page, errors };
}

/** Jumps off the start and brakes in the air, so that the ghost runs ahead and is seen. For the picture. */
async function letGhostPass(page: Page): Promise<void> {
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(JUMP_AFTER[0]);
  await page.keyboard.down('Space');
  await page.waitForTimeout(GHOST_AHEAD);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(GHOST_AHEAD);
  await page.screenshot({ path: join(shots, 'ghost.png') });
  await page.keyboard.up('KeyS');
  await page.keyboard.up('Space');
}

/** Plays with W and Space until a run is finished. A slow computer may need more than one try. */
async function playRun(page: Page): Promise<void> {
  for (const wait of JUMP_AFTER) {
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(400);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(wait);
    await page.keyboard.down('Space');
    const toast = page.locator('.toast.on', { hasText: 'NEW BEST' });
    const isThere = await toast.waitFor({ timeout: RUN_TIMEOUT }).then(() => true, () => false);
    await page.keyboard.up('Space');
    await page.keyboard.up('KeyW');
    if (isThere) return;
  }
  throw new Error('No try reached the finish.');
}

const base = await realpath(await mkdtemp(join(tmpdir(), 'course-board-tour-')));
const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const runner = createServerModuleRunner(vite.environments.ssr, { hmr: false });
const browser = await launch(chromium, BROWSER_ARGS, CHANNEL);
try {
  await mkdir(shots, { recursive: true });
  const prepare = await runner.import<typeof import('./prepare')>(resolve(import.meta.dirname, 'prepare.ts'));
  const boards = await prepare.makeBoards(base, original === undefined ? null : resolve(original));
  const site = await prepare.buildSite(base, boards);
  done('made a board with three people, and a site');

  let weather: Weather = 'good';
  const forms: string[] = [];
  const asked: string[] = [];
  const context = await browser.newContext({ viewport: VIEW, permissions: ['clipboard-read', 'clipboard-write'] });
  await context.route(/.*/, async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === SITE) {
      const file = site.get(url.pathname === '/' ? '/index.html' : url.pathname);
      await (file === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ contentType: file.type, body: Buffer.from(file.body) }));
      return;
    }
    if (url.origin === GITHUB) {
      forms.push(url.href);
      await route.fulfill({ contentType: 'text/html', body: '<title>Not GitHub</title>' });
      return;
    }
    asked.push(url.href);
    const place = `/${REPOSITORY}/main/`;
    if (url.origin !== RAW || !url.pathname.startsWith(place) || weather === 'offline') {
      await route.abort();
      return;
    }
    const headers = { 'access-control-allow-origin': '*' };
    const text = weather === 'empty' ? null : await readFile(join(boards, url.pathname.slice(place.length)), 'utf8').catch(() => null);
    if (text === null) await route.fulfill({ status: 404, headers, body: '404: Not Found' });
    else await route.fulfill({ headers, contentType: 'text/plain', body: weather === 'hostile' ? text.replace('first-one', '<img src=x onerror=alert(1)>') : text });
  });

  const { page, errors } = await openSite(context);
  const board = page.locator('.board');
  await board.locator('.board-runs li').first().waitFor();
  assert.deepEqual(await board.locator('.board-name').allTextContents(), ['1. first-one', '2. second_one']);
  assert.match((await board.textContent()) ?? '', /does not prove that a person pressed them/);
  assert.ok(await board.getByText('Map by 8liam, version 1', { exact: true }).isVisible());
  assert.equal(asked.length, 1);
  await board.getByRole('button', { name: '64 ticks' }).click();
  assert.deepEqual(await board.locator('.board-name').allTextContents(), ['1. slow-ticks']);
  await board.getByRole('button', { name: '128 ticks' }).click();
  await page.screenshot({ path: join(shots, 'board.png') });
  done('the board shows both lists, and what a time means');

  const time = (await board.locator('.board-time').first().textContent()) ?? '';
  await board.getByRole('button', { name: 'Watch' }).first().click();
  await page.locator('.watching b', { hasText: `WATCHING ${time}` }).waitFor();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(shots, 'watching.png') });
  await page.locator('.toast.on', { hasText: time }).waitFor();
  await page.keyboard.press('Escape');
  await board.waitFor();
  done(`watched the first run to its finish, ${time}`);

  await board.getByRole('button', { name: 'Race' }).first().click();
  await page.locator('.message', { hasText: 'You race first-one' }).waitFor();
  await board.getByRole('button', { name: 'Stop racing' }).waitFor();
  await page.locator('.play').click();
  await page.locator('.hud').waitFor();
  await letGhostPass(page);
  await playRun(page);
  await page.screenshot({ path: join(shots, 'raced.png') });
  await page.keyboard.press('Escape');
  await board.waitFor();
  done('raced it and finished a run with the keyboard');

  const send = board.getByRole('button', { name: /^Submit best, / });
  const own = (await send.textContent()) ?? '';
  const opening = context.waitForEvent('page');
  await send.click();
  const form = await opening;
  await form.waitForLoadState();
  const address = new URL(forms[0] ?? '');
  assert.equal(address.origin + address.pathname, `${GITHUB}/${REPOSITORY}/issues/new`);
  assert.deepEqual(Object.fromEntries(address.searchParams), { template: 'run.yml', title: `Run on ${BOARD_MAP}`, map: BOARD_MAP });
  assert.equal(await form.evaluate('window.opener'), null);
  await form.close();
  const text = String(await page.evaluate('navigator.clipboard.readText()'));
  assert.ok(await page.locator('.message', { hasText: 'in the clipboard' }).isVisible());
  assert.equal(await board.getByRole('link', { name: 'Open the form' }).getAttribute('href'), address.href);
  await page.screenshot({ path: join(shots, 'submitted.png') });
  done(`"${own}" filled the clipboard with ${text.length} characters and opened the form`);

  assert.equal(await prepare.submit(boards, PLAYER, address.searchParams.get('map') ?? '', text), null);
  const again = await openSite(context);
  await again.page.locator('.board-name', { hasText: PLAYER.login }).waitFor();
  await again.page.screenshot({ path: join(shots, 'on-the-board.png') });
  done('the check took what was in the clipboard, and the run is on the board');

  const lines = { empty: 'This version of the map is not on the leaderboard.', offline: 'The leaderboard does not answer.', hostile: 'The leaderboard can not be read.' } as const;
  for (const kind of ['empty', 'offline', 'hostile'] as const) {
    weather = kind;
    const other = await openSite(context);
    await other.page.locator('.board', { hasText: lines[kind] }).waitFor();
    assert.equal(await other.page.locator('.board button').count(), 0);
    assert.equal(await other.page.locator('.board img').count(), 0);
    await other.page.locator('.play').click();
    await other.page.locator('.hud').waitFor();
    assert.deepEqual(other.errors, []);
    await other.page.close();
  }
  done('with no board, no network or a broken board there is one line, and the game plays');
  assert.deepEqual([...errors, ...again.errors], []);
  assert.ok((await readdir(shots)).length > 0);
  console.log(`Pictures are in ${shots}`);
} finally {
  await browser.close();
  await runner.close();
  await vite.close();
  await rm(base, { recursive: true, force: true });
}
