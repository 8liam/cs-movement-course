/**
 * Opens a site on a phone, in Chromium and in WebKit: watches the record, pulls the bar, turns the phone, picks runs
 * and maps, and does without a record and without a network. The board comes from a folder, GitHub is never asked.
 *
 * node tools/viewer/run.ts [chromium|webkit|all] [folder for pictures]
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import type { Browser, BrowserContext, Page, Route } from 'playwright-core';
import { createServer, createServerModuleRunner } from 'vite';
import { launch } from '../browsers/launch.ts';
import {
  BROWSER_ARGS, DENSITY, HOLDER, LEAST_TARGET, PAGE_TIMEOUT, PHONE, PHONE_ON_ITS_SIDE, QUIET_MAP, RAW, REPOSITORY, RUN_MAPS, SHOTS_FOLDER, SITE,
  SITE_TITLE, SMALL_PHONE, STEPS_MAP,
} from './viewer.config.ts';

const [wanted = 'all', pictures = join(tmpdir(), SHOTS_FOLDER)] = process.argv.slice(2);
const shots = resolve(pictures);
const startedAt = performance.now();

type Prepared = typeof import('./prepare');
type Site = Awaited<ReturnType<Prepared['buildSite']>>;

/** What is on the table when a phone opens the page. */
interface Table {
  readonly boards: string;
  readonly many: Site;
  readonly one: Site;
  readonly sharedRun: string;
}

/** Playwright gives its phones no mouse in Chromium. WebKit says there is one, so the page is told otherwise. */
const ONLY_TOUCH = `(() => {
  const ask = window.matchMedia.bind(window);
  window.matchMedia = (query) => ask(query.includes('any-pointer: fine') ? 'not all' : query);
  window.copied = [];
  Object.defineProperty(navigator, 'share', { value: async (data) => { window.copied.push(data.url); } });
})()`;

class Phone {
  readonly page: Page;
  readonly errors: string[] = [];
  readonly asked: string[] = [];
  isOffline = false;
  private readonly context: BrowserContext;

  private constructor(context: BrowserContext, page: Page) {
    this.context = context;
    this.page = page;
    page.setDefaultTimeout(PAGE_TIMEOUT);
    page.on('pageerror', (error) => this.errors.push(error.message));
  }

  static async open(browser: Browser, { boards }: Table, site: Site, address: string, isOffline = false): Promise<Phone> {
    const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: DENSITY, hasTouch: true, isMobile: true });
    await context.addInitScript(ONLY_TOUCH);
    const phone = new Phone(context, await context.newPage());
    phone.isOffline = isOffline;
    await context.route(/.*/, (route) => phone.answer(route, boards, site));
    await phone.page.goto(`${SITE}/${address}`);
    return phone;
  }

  async close(): Promise<void> {
    assert.deepEqual(this.errors, []);
    await this.context.close();
  }

  private async answer(route: Route, boards: string, site: Site): Promise<void> {
    const url = new URL(route.request().url());
    if (url.origin === SITE) {
      const file = site.get(url.pathname === '/' ? '/index.html' : url.pathname);
      await (file === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ contentType: file.type, body: Buffer.from(file.body) }));
      return;
    }
    this.asked.push(url.href);
    const place = `/${REPOSITORY}/main/`;
    if (this.isOffline || url.origin !== RAW || !url.pathname.startsWith(place)) {
      await route.abort();
      return;
    }
    const headers = { 'access-control-allow-origin': '*' };
    const text = await readFile(join(boards, url.pathname.slice(place.length)), 'utf8').catch(() => null);
    await (text === null ? route.fulfill({ status: 404, headers, body: '404: Not Found' }) : route.fulfill({ headers, contentType: 'text/plain', body: text }));
  }

  /** Waits until a run is on, with this in its name. */
  async plays(name: string): Promise<void> {
    await this.page.locator('.viewer-about', { hasText: name }).waitFor();
    await this.page.locator('.viewer-controls').waitFor();
  }

  async says(text: string): Promise<void> {
    await this.page.locator('.viewer-status', { hasText: text }).waitFor();
  }

  tap(name: string): Promise<void> {
    return this.page.getByRole('button', { name, exact: true }).tap();
  }

  /** The numbers on the page change with the next frame. */
  private async settle(): Promise<void> {
    await this.page.evaluate('new Promise((settle) => requestAnimationFrame(() => requestAnimationFrame(() => settle(null))))');
  }

  async tick(): Promise<number> {
    await this.settle();
    return Number(await this.page.locator('.viewer-bar').getAttribute('aria-valuenow'));
  }

  async clock(): Promise<number> {
    await this.settle();
    return Number(await this.page.locator('.viewer-clock').textContent());
  }

  /** Pulls the bar with a pointer, from one share of it to another. */
  async pull(from: number, to: number): Promise<void> {
    const box = await this.page.locator('.viewer-bar-track').boundingBox();
    assert.ok(box);
    const y = box.y + box.height / 2;
    await this.page.mouse.move(box.x + box.width * from, y);
    await this.page.mouse.down();
    await this.page.mouse.move(box.x + box.width * to, y, { steps: 8 });
    await this.page.mouse.up();
  }

  async shot(name: string): Promise<void> {
    await this.page.screenshot({ path: join(shots, `${name}.png`), scale: 'css' });
  }

  /** Everything is inside of the screen, large enough for a thumb, and nothing lies on something else. */
  async checkLayout(where: string): Promise<void> {
    const problems: unknown = await this.page.evaluate(`(() => {
      const problems = [];
      const shown = [...document.querySelectorAll('.viewer button, .viewer-bar, .viewer-clock, .viewer-gauge, .viewer-keys')].filter((node) => node.checkVisibility());
      const boxes = shown.map((node) => ({ node, name: node.ariaLabel || node.textContent || node.className, box: node.getBoundingClientRect() }));
      for (const { node, name, box } of boxes) {
        if (box.left < 0 || box.top < 0 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) problems.push(name + ' is off the screen');
        const plate = node.closest('.viewer-plate').getBoundingClientRect();
        if (box.left < plate.left || box.right > plate.right || box.bottom > plate.bottom) problems.push(name + ' runs out of its panel');
        const isTarget = node.matches('button, .viewer-bar');
        if (isTarget && (box.width < ${LEAST_TARGET} || box.height < ${LEAST_TARGET})) problems.push(name + ' is small: ' + box.width + ' x ' + box.height);
        for (const other of boxes) {
          if (other.node === node) break;
          const [across, down] = [Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left), Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top)];
          if (across > 0.5 && down > 0.5) problems.push(name + ' lies on ' + other.name);
        }
      }
      if (document.documentElement.scrollWidth > innerWidth || scrollY !== 0) problems.push('The page scrolls');
      return problems;
    })()`);
    assert.deepEqual(problems, [], where);
  }
}

/** What the canvas shows is no single colour. */
async function hasPicture(page: Page): Promise<boolean> {
  const bytes = await page.screenshot({ clip: { x: 60, y: 120, width: 270, height: 300 }, scale: 'css' });
  return bytes.length > 8000;
}

async function watchRecord(browser: Browser, name: string, table: Table): Promise<void> {
  const phone = await Phone.open(browser, table, table.one, '');
  const { page } = phone;
  assert.equal(await page.locator('.notice, .play').count(), 0);
  await phone.plays(HOLDER.login);
  assert.equal(await page.locator('.viewer-list').isVisible(), false);
  await page.waitForFunction("Number(document.querySelector('.viewer-clock').textContent) > 0.3");
  await phone.tap('Pause');
  const still = await phone.tick();
  await page.waitForTimeout(300);
  assert.equal(await phone.tick(), still);

  await phone.pull(0.2, 0.6);
  const at = await phone.clock();
  const tick = await phone.tick();
  assert.ok(tick > still);
  // Always the same place, because there are moments when the player sees nothing but a wall.
  assert.ok(await hasPicture(page));
  await phone.checkLayout('portrait');
  await phone.shot(`${name}-portrait`);
  await phone.pull(0.6, 0.1);
  assert.ok((await phone.clock()) < at);
  await phone.pull(0.1, 0.6);
  assert.equal(await phone.tick(), tick);
  assert.equal(await phone.clock(), at);

  await phone.tap('See the player from behind');
  await page.waitForTimeout(200);
  await phone.shot(`${name}-behind`);
  await page.setViewportSize(PHONE_ON_ITS_SIDE);
  await page.waitForTimeout(300);
  await phone.checkLayout('landscape');
  await phone.shot(`${name}-landscape-behind`);
  await phone.tap('See through the eyes of the player');
  await page.waitForTimeout(200);
  await phone.shot(`${name}-landscape`);
  await page.setViewportSize(SMALL_PHONE);
  await page.waitForTimeout(300);
  await phone.checkLayout('small');
  await phone.shot(`${name}-small`);
  await page.setViewportSize(PHONE);

  await page.locator('.viewer-bar').focus();
  await page.keyboard.press('Home');
  assert.equal(await phone.tick(), 0);
  await page.keyboard.press('ArrowRight');
  assert.ok((await phone.tick()) > 0);
  await phone.tap('2x');
  await phone.pull(0.5, 0.97);
  await phone.tap('Play');
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
  assert.equal(await phone.tick(), Number(await page.locator('.viewer-bar').getAttribute('aria-valuemax')));
  const time = await phone.clock();
  assert.match((await page.locator('.viewer-about').textContent()) ?? '', new RegExp(time.toFixed(2).replace('.', String.raw`\.`)));

  await phone.tap('Share');
  await phone.tap('Send me the link');
  const links: unknown = await page.evaluate('window.copied');
  assert.ok(Array.isArray(links));
  assert.match(String(links[0]), /^https:\/\/viewer\.test\/#(run=|bhop$)/);
  assert.equal(links[1], `${SITE}/#bhop`);
  await phone.close();
}

async function pickMapsAndRuns(browser: Browser, name: string, table: Table): Promise<void> {
  const phone = await Phone.open(browser, table, table.many, '');
  const { page } = phone;
  await page.getByRole('heading', { name: SITE_TITLE }).waitFor();
  assert.equal(phone.asked.length, 0);
  await phone.shot(`${name}-maps`);
  await page.locator('.viewer-map').nth([...RUN_MAPS, QUIET_MAP, STEPS_MAP].toSorted().indexOf(STEPS_MAP)).tap();
  await phone.plays('pro-one');
  await phone.tap('Runs');
  await page.locator('.viewer-sheet .viewer-segment', { hasText: 'TP' }).tap();
  await page.locator('.viewer-run', { hasText: 'tp-one' }).waitFor();
  await page.waitForTimeout(200);
  await phone.shot(`${name}-runs`);
  await page.locator('.viewer-run', { hasText: 'tp-one' }).tap();
  await phone.plays('tp-one');
  await phone.tap('All maps');
  await page.locator('.viewer-list').waitFor();
  await page.goBack();
  await phone.plays('pro-one');

  for (const id of ['surf-canal', 'kz-wells']) {
    await page.evaluate(`location.hash = '${id}'`);
    await phone.plays(HOLDER.login);
    await phone.tap('Pause');
    await phone.pull(0.1, 0.45);
    await page.waitForTimeout(150);
    await phone.shot(`${name}-${id}`);
    await phone.tap('See the player from behind');
    await page.waitForTimeout(150);
    await phone.shot(`${name}-${id}-behind`);
    await phone.tap('See through the eyes of the player');
  }

  await page.evaluate(`location.hash = '${QUIET_MAP}'`);
  await phone.says('Nobody has finished this map yet.');
  await page.waitForTimeout(400);
  assert.ok(await hasPicture(page));
  await phone.checkLayout('without a record');
  await phone.shot(`${name}-no-record`);
  await phone.close();
}

async function doWithout(browser: Browser, name: string, table: Table): Promise<void> {
  const phone = await Phone.open(browser, table, table.one, '', true);
  const { page } = phone;
  await phone.says('The leaderboard does not answer.');
  await page.waitForTimeout(400);
  assert.ok(await hasPicture(page));
  await phone.checkLayout('offline');
  await phone.shot(`${name}-offline`);
  phone.isOffline = false;
  await phone.tap('Try again');
  await phone.plays(HOLDER.login);
  await phone.close();

  const shared = await Phone.open(browser, table, table.many, `#run=${table.sharedRun}`, true);
  await shared.plays('Shared run');
  await shared.close();

  const broken = await Phone.open(browser, table, table.many, '#run=%3Cimg%20src=x%3E');
  await broken.page.locator('.viewer-list-message:not(:empty)').waitFor();
  assert.equal(await broken.page.locator('img').count(), 0);
  await broken.close();
}

const base = await realpath(await mkdtemp(join(tmpdir(), 'course-viewer-tour-')));
const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const runner = createServerModuleRunner(vite.environments.ssr, { hmr: false });
function done(what: string): void {
  console.log(`ok  ${((performance.now() - startedAt) / 1000).toFixed(1).padStart(5)} s  ${what}`);
}

try {
  await mkdir(shots, { recursive: true });
  const prepare = await runner.import<Prepared>(resolve(import.meta.dirname, 'prepare.ts'));
  const boards = await prepare.makeBoards(base);
  const table: Table = {
    boards,
    many: await prepare.buildSite(base, boards, [...RUN_MAPS, QUIET_MAP, STEPS_MAP]),
    one: await prepare.buildSite(base, boards, ['bhop']),
    sharedRun: await prepare.fixtureRun('bhop'),
  };
  done('made a board and two sites');
  const types = [chromium, webkit].filter((type) => wanted === 'all' || type.name() === wanted);
  assert.ok(types.length > 0, `There is no ${wanted} here.`);
  for (const type of types) {
    const name = type.name();
    const browser = await launch(type, type === chromium ? BROWSER_ARGS : []);
    try {
      await watchRecord(browser, name, table);
      done(`${name}: one map opens with its record, and the bar, the cameras, the speeds and sharing work`);
      await pickMapsAndRuns(browser, name, table);
      done(`${name}: picked maps and runs, and flew around a map that nobody finished`);
      await doWithout(browser, name, table);
      done(`${name}: offline, a shared run and a broken one`);
    } finally {
      await browser.close();
    }
  }
  console.log(`Pictures are in ${shots}`);
} finally {
  await runner.close();
  await vite.close();
  await rm(base, { recursive: true, force: true });
}
