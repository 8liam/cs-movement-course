/**
 * Builds a site with a leaderboard and uses it in a real browser: looks at the board, watches a run, races one,
 * plays, sends the run and waits for it to be on the board. The board comes from a folder, GitHub is never asked,
 * and the form is not opened. What the game wrote into its address, or into the clipboard, then goes through the same
 * check as an issue.
 *
 * node tools/board/run.ts [folder of a board repository] [folder for pictures]
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import type { BrowserContext, Page, Route } from 'playwright-core';
import { createServer, createServerModuleRunner } from 'vite';
import { launch } from '../browsers/launch.ts';
import {
  BOARD_MAP, BROWSER_ARGS, CHANNEL, GHOST_AHEAD, GITHUB, JUMP_AFTER, KZ_SITE_MAP, LONG_PLAYER, PAGE_TIMEOUT, PLAYER, POLL_TIME, RAW, REPOSITORY,
  RUN_TIMEOUT, SHOTS_FOLDER, SITE, SITE_MAP, STAGE_PERSON, STAGE_SITE_MAP, STEP_TIMES, VIEW,
} from './board.config.ts';

const [original, pictures = join(tmpdir(), SHOTS_FOLDER)] = process.argv.slice(2);
const shots = resolve(pictures);
const startedAt = performance.now();

function done(what: string): void {
  console.log(`ok  ${((performance.now() - startedAt) / 1000).toFixed(1).padStart(5)} s  ${what}`);
}

/** How GitHub answers: with the files, with nothing, or not at all. */
type Weather = 'good' | 'empty' | 'offline' | 'hostile';

async function openSite(context: BrowserContext, map: string = SITE_MAP): Promise<{ readonly page: Page; readonly errors: readonly string[] }> {
  const page = await context.newPage();
  page.setDefaultTimeout(PAGE_TIMEOUT);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${SITE}/#${map}`);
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

function hasCard(page: Page, timeout = RUN_TIMEOUT): Promise<boolean> {
  return page.locator('.finish:not([hidden])').waitFor({ timeout }).then(() => true, () => false);
}

/** Plays with W and Space until a run is finished. A slow computer may need more than one try. */
async function playRun(page: Page): Promise<void> {
  for (const wait of JUMP_AFTER) {
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(400);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(wait);
    await page.keyboard.down('Space');
    const isThere = await hasCard(page);
    await page.keyboard.up('Space');
    await page.keyboard.up('KeyW');
    if (isThere) return;
  }
  throw new Error('No try reached the finish.');
}

/** Jumps onto the step, sets a checkpoint, teleports to it and jumps on to the finish. */
async function playSteps(page: Page): Promise<void> {
  const { jump, stand, beforeSecond } = STEP_TIMES;
  const leap = async (wait: number): Promise<void> => {
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(wait);
    await page.keyboard.press('Space', { delay: 60 });
  };
  for (const first of JUMP_AFTER) {
    for (const second of beforeSecond) {
      await page.keyboard.press('KeyR');
      await page.waitForTimeout(400);
      await leap(first);
      await page.waitForTimeout(jump);
      await page.keyboard.up('KeyW');
      await page.waitForTimeout(stand);
      await page.keyboard.press('Digit1');
      await page.waitForTimeout(100);
      await page.keyboard.press('Digit2');
      await page.waitForTimeout(200);
      await leap(second);
      const isThere = await hasCard(page, 1500);
      await page.keyboard.up('KeyW');
      if (isThere) return;
    }
  }
  throw new Error('No try reached the finish of the steps.');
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
  done('made a board with three people, another one for KZ, and a site');

  let weather: Weather = 'good';
  const forms: string[] = [];
  const asked: string[] = [];
  const context = await browser.newContext({ viewport: VIEW, permissions: ['clipboard-read', 'clipboard-write'] });
  const answer = async (route: Route): Promise<void> => {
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
  };
  await context.route(/.*/, answer);

  const { page, errors } = await openSite(context);
  const board = page.locator('.board');
  await board.locator('.board-runs li').first().waitFor();
  assert.deepEqual(await board.locator('.board-name').allTextContents(), ['first-one', 'second_one', 'slow-one']);
  assert.match((await board.textContent()) ?? '', /does not prove that a person pressed them/);
  assert.ok(await board.getByText('Version 1 of the map. 128 ticks.', { exact: true }).isVisible());
  assert.equal(await page.locator('.start-by').textContent(), 'Bhop map by 8liam');
  assert.equal(asked.length, 1);
  assert.equal(await board.locator('.segment').count(), 0);
  await page.screenshot({ path: join(shots, 'board.png') });
  done('the board shows one list, the tick rate, and what a time means');

  const time = (await board.locator('.board-time').first().textContent()) ?? '';
  await board.getByRole('button', { name: 'Watch' }).first().click();
  await page.locator('.watching b', { hasText: `WATCHING ${time}` }).waitFor();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(shots, 'watching.png') });
  await page.locator('.toast.on', { hasText: time }).waitFor();
  await page.keyboard.press('Escape');
  await board.waitFor();
  done(`watched the first run to its finish, ${time}`);

  const race = board.getByRole('button', { name: 'Race' }).first();
  await race.click();
  await page.locator('.message', { hasText: 'You race first-one' }).waitFor();
  assert.equal(await race.getAttribute('aria-pressed'), 'true');
  await page.locator('.play').click();
  await page.locator('.hud').waitFor();
  // One click is enough for the mouse and for fullscreen, also where the browser has no raw mouse.
  await page.waitForFunction('document.pointerLockElement !== null && document.fullscreenElement !== null');
  await letGhostPass(page);
  await playRun(page);
  const card = page.locator('.finish');
  await card.locator('.finish-send', { hasText: 'Submit to the leaderboard' }).waitFor();
  const own = (await card.locator('.finish-time').textContent()) ?? '';
  assert.match((await card.textContent()) ?? '', /first-one/);
  await page.screenshot({ path: join(shots, 'finished.png') });
  // Longer than a short message stays.
  await page.waitForTimeout(3000);
  assert.ok(await card.isVisible());
  await page.keyboard.press('KeyV');
  await page.locator('.watching b', { hasText: `WATCHING ${own}` }).waitFor();
  assert.ok(await card.isHidden());
  await page.keyboard.press('KeyV');
  await card.waitFor();
  done(`raced it and finished a run of ${own} with the keyboard, and the card stays until there is another run`);

  await page.clock.install();
  const opening = context.waitForEvent('page');
  await page.keyboard.press('Enter');
  const form = await opening;
  await form.waitForLoadState();
  assert.equal(forms.length, 1);
  const address = new URL(forms[0] ?? '');
  const text = address.searchParams.get('run') ?? '';
  assert.equal(address.origin + address.pathname, `${GITHUB}/${REPOSITORY}/issues/new`);
  assert.deepEqual(Object.fromEntries(address.searchParams), { template: 'run.yml', title: `Run on ${BOARD_MAP}`, map: BOARD_MAP, run: text });
  assert.equal(await form.evaluate('window.opener'), null);
  await form.close();
  const sent = page.locator('.sent');
  await sent.locator('h2', { hasText: 'One step left' }).waitFor();
  assert.equal(await sent.getByRole('link', { name: 'Open GitHub again' }).getAttribute('href'), address.href);
  assert.match((await board.locator('.run.mine').textContent()) ?? '', /You.*not on the leaderboard yet/);
  await sent.getByRole('button', { name: 'Copy the run' }).click();
  await page.locator('.message', { hasText: 'in the clipboard' }).waitFor();
  assert.equal(await page.evaluate('navigator.clipboard.readText()'), text);
  await page.screenshot({ path: join(shots, 'submitted.png') });
  done(`Enter opened the form with the run in it, ${address.href.length} characters`);

  await page.clock.fastForward(POLL_TIME);
  await page.waitForTimeout(500);
  assert.ok(await sent.locator('h2', { hasText: 'One step left' }).isVisible());
  assert.equal(await prepare.submit(boards, PLAYER, address.searchParams.get('map') ?? '', text), null);
  await page.clock.fastForward(POLL_TIME);
  await sent.locator('h2', { hasText: /You hold the record|You are \d/ }).waitFor();
  assert.match((await board.locator('.run.mine').textContent()) ?? '', new RegExp(`^\\d${PLAYER.login}${own.replace(' s', '')}`));
  await sent.getByRole('button', { name: 'Copy link' }).click();
  assert.equal(await page.evaluate('navigator.clipboard.readText()'), `${SITE}/#run=${text}`);
  await page.screenshot({ path: join(shots, 'on-the-board.png') });
  done('the check took what was in the address, and the menu says by itself that the run is on the board');

  assert.equal(await page.locator('.runs').getByRole('button', { name: 'Submit' }).count(), 0);
  assert.equal(await page.evaluate("JSON.parse(localStorage.getItem('cs-movement-course.v1')).person"), PLAYER.id);
  done('it knows the player there now, and offers no run again that is no faster');

  const long = await prepare.longRun(boards);
  const other = await browser.newContext({ viewport: VIEW, permissions: ['clipboard-read', 'clipboard-write'] });
  await other.route(/.*/, answer);
  await other.addInitScript(`if (localStorage.getItem('${long.key}') === null) localStorage.setItem('${long.key}', '${long.value}')`);
  const { page: longPage, errors: longErrors } = await openSite(other);
  const longOpening = other.waitForEvent('page');
  await longPage.locator('.runs').getByRole('button', { name: 'Submit' }).click();
  await longOpening;
  assert.equal(new URL(forms[1] ?? '').searchParams.get('run'), null);
  await longPage.locator('.sent', { hasText: 'Paste it into the field' }).waitFor();
  assert.equal(await longPage.evaluate('navigator.clipboard.readText()'), long.data);
  assert.equal(await prepare.submit(boards, LONG_PLAYER, BOARD_MAP, long.data), null);
  await other.close();
  done(`a run of ${long.data.length} characters goes through the clipboard`);

  const kz = await openSite(context, KZ_SITE_MAP);
  const lists = kz.page.locator('.board');
  await lists.locator('.board-name', { hasText: 'pro-one' }).waitFor();
  assert.deepEqual(await lists.locator('.segment').allTextContents(), ['Pro', 'TP']);
  await lists.getByRole('button', { name: 'TP', exact: true }).click();
  assert.deepEqual(await lists.locator('.board-name').allTextContents(), ['tp-one1 teleport']);
  assert.match((await lists.textContent()) ?? '', /1 teleport.*/);
  await kz.page.screenshot({ path: join(shots, 'kz-board.png') });
  await kz.page.locator('.play').click();
  await kz.page.locator('.hud').waitFor();
  await playSteps(kz.page);
  assert.match((await kz.page.locator('.finish').textContent()) ?? '', /TP.*1 teleport.*Submit to TP/);
  assert.match((await kz.page.locator('.clock-best').textContent()) ?? '', /^PRO none yet\nTP \d/);
  await kz.page.screenshot({ path: join(shots, 'kz-finished.png') });
  const kzOpening = context.waitForEvent('page');
  await kz.page.keyboard.press('Enter');
  await (await kzOpening).close();
  await kz.page.locator('.sent').waitFor();
  assert.ok(await lists.locator('.segment[aria-pressed="true"]', { hasText: 'TP' }).isVisible());
  done('a map with checkpoints has Pro and TP, and a run with a teleport goes to TP');

  const staged = await openSite(context, STAGE_SITE_MAP);
  await staged.page.locator('.board-name', { hasText: STAGE_PERSON.login }).waitFor();
  const askedBefore = asked.length;
  await staged.page.locator('.play').click();
  await staged.page.locator('.hud').waitFor();
  const trainer = staged.page.locator('.trainer');
  assert.ok(await trainer.isHidden());
  await staged.page.keyboard.press('KeyG');
  await trainer.waitFor();
  const atStage = staged.page.locator('.toast', { hasText: `against the record of ${STAGE_PERSON.login}` }).waitFor({ state: 'attached', timeout: RUN_TIMEOUT * JUMP_AFTER.length });
  await Promise.all([atStage, playRun(staged.page)]);
  // The board has the time of the record. Its stages come from playing it, and it is asked for once.
  assert.equal(asked.length, askedBefore + 1);
  const table = staged.page.locator('.stage-table');
  assert.deepEqual(await table.locator('tr th:first-child').allTextContents(), ['To', 'Stage 1', 'Finish', 'All']);
  assert.equal(await table.locator('td:is(.ahead, .behind, .even)').count(), 3);
  assert.match((await trainer.textContent()) ?? '', /\d+% sync/);
  await staged.page.screenshot({ path: join(shots, 'stages.png') });
  assert.equal(await staged.page.evaluate("JSON.parse(localStorage.getItem('cs-movement-course.v1')).personal.trainer"), true);
  done('at a stage it says how far from the record that is, and the strafe trainer counts');

  const lines = { empty: 'This version of the map is not on the leaderboard.', offline: 'The leaderboard does not answer.', hostile: 'The leaderboard can not be read.' } as const;
  for (const kind of ['empty', 'offline', 'hostile'] as const) {
    weather = kind;
    const empty = await openSite(context);
    await empty.page.locator('.board', { hasText: lines[kind] }).waitFor();
    assert.equal(await empty.page.locator('.board button').count(), 0);
    assert.equal(await empty.page.locator('.board img').count(), 0);
    await empty.page.locator('.play').click();
    await empty.page.locator('.hud').waitFor();
    assert.deepEqual(empty.errors, []);
    await empty.page.close();
  }
  done('with no board, no network or a broken board there is one line, and the game plays');
  assert.deepEqual([...errors, ...longErrors, ...kz.errors, ...staged.errors], []);
  assert.ok((await readdir(shots)).length > 0);
  console.log(`Pictures are in ${shots}`);
} finally {
  await browser.close();
  await runner.close();
  await vite.close();
  await rm(base, { recursive: true, force: true });
}
