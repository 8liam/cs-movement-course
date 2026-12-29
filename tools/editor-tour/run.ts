/**
 * Uses the editor as a person would, with the mouse and the keyboard of a real browser: builds a small
 * course, saves it, loads the page again, plays it, goes through everything that can go wrong with files, and
 * makes three more maps from nothing, builds what has to be exact, asks whether it can be done, and publishes maps. In Chromium, Firefox and WebKit, or those named after `--browsers`.
 * `--part maps` and `--part checks` do one half of it, for two computers at the same time.
 * Takes pictures on the way. The page is only read, never told what to do.
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, firefox, webkit } from 'playwright-core';
import type { Browser, BrowserType } from 'playwright-core';
import { createServer } from 'vite';
import { z } from 'zod';
import { BROWSERS_FLAG } from '../browsers/browsers.config.ts';
import type { BrowserName } from '../browsers/browsers.types.ts';
import { launch } from '../browsers/launch.ts';
import { wantedBrowsers } from '../browsers/wanted.ts';
import { check } from './check.ts';
import { BROWSER_ARGS, CHANNEL, DRAG, FINISH_BY, GRAPHICS_WAIT, HOPS, HOPS_TIMEOUT, JUMP_AT, HOP_X, LOCK_SPOT, LOCK_WAIT, PLAY_TIMEOUT, PLAY_TRIES, SHOTS_FOLDER, SIZES } from './editor-tour.config.ts';
import { fromNothing } from './from-nothing.ts';
import { Hands, part } from './hands.ts';
import type { Tour } from './hands.ts';
import { movers } from './movers.ts';
import { precise } from './precise.ts';
import { publish } from './publish.ts';

const { values: wanted, positionals } = parseArgs({ allowPositionals: true, options: { [BROWSERS_FLAG]: { type: 'string' }, part: { type: 'string' } } });
const folder = resolve(positionals[0] ?? join(tmpdir(), SHOTS_FOLDER));
const startedAt = performance.now();
const framesSchema = z.object({ gaps: z.array(z.number()), work: z.array(z.number()) });
const TYPES = { chromium, firefox, webkit } as const satisfies Record<BrowserName, BrowserType>;

function say(what: string): void {
  console.log(`ok  ${((performance.now() - startedAt) / 1000).toFixed(1).padStart(5)} s  ${what}`);
}

/** Only the full Chromium has a mouse to lock. The others have one build. */
async function open(name: BrowserName): Promise<Browser> {
  if (name !== 'chromium') return launch(TYPES[name]);
  try {
    return await chromium.launch({ channel: CHANNEL, args: BROWSER_ARGS });
  } catch {
    return launch(chromium, BROWSER_ARGS);
  }
}

/** Asks for the mouse the way the game does, on an empty page. */
async function canLock(browser: Browser, url: string): Promise<boolean> {
  const page = await browser.newPage();
  await page.goto(`${url}?edit=none`);
  await page.mouse.click(LOCK_SPOT, LOCK_SPOT);
  const answer = await page.evaluate(`new Promise((settle) => {
    document.addEventListener('pointerlockchange', () => settle(document.pointerLockElement !== null));
    document.addEventListener('pointerlockerror', () => settle(false));
    setTimeout(() => settle(false), ${LOCK_WAIT});
    Promise.resolve(document.body.requestPointerLock()).catch(() => settle(false));
  })`);
  await page.close();
  return answer === true;
}

async function build(hands: Hands, { done }: Tour): Promise<void> {
  const { page } = hands;
  await hands.shot('01-first-look');
  await hands.pick('finish, finish zone');
  await page.getByRole('option', { name: 'Finish, block' }).click({ modifiers: ['ControlOrMeta'] });
  assert.equal(await hands.chosen.count(), 2);
  await hands.type('Move this far, Z', String(FINISH_BY));
  await hands.leaveField();

  for (const [index, ahead] of HOPS.entries()) {
    await hands.button('Block').click();
    await hands.type('Place, X', String(HOP_X));
    await hands.type('Place, Y', '-16');
    // The last one is put wrong first, to be moved by a sum.
    await hands.type('Place, Z', index === HOPS.length - 1 ? String(ahead + 100) : String(ahead));
    await hands.leaveField();
  }
  await hands.shot('02-four-blocks');
  assert.equal((await hands.map()).parts.length, 7);
  await hands.type('Place, Z', `${HOPS[3] + 100} - 100`);
  await hands.leaveField();
  assert.deepEqual(part(await hands.map(), 'block-4').min, [HOP_X, -16, HOPS[3]]);
  done('built four more blocks and moved one by exact numbers');

  await hands.key('ControlOrMeta+z');
  assert.equal(part(await hands.map(), 'block-4').min?.[2], HOPS[3] + 100);
  await hands.key('ControlOrMeta+Shift+z');
  assert.equal(part(await hands.map(), 'block-4').min?.[2], HOPS[3]);
  done('undo and redo');

  await hands.key('ControlOrMeta+c');
  await page.mouse.move(900, 600);
  await hands.key('ControlOrMeta+v');
  assert.equal((await hands.map()).parts.length, 8);
  await hands.key('Delete');
  assert.equal((await hands.map()).parts.length, 7);
  done('copied, pasted and deleted');
}

async function pull(hands: Hands, { done }: Tour): Promise<void> {
  const { page } = hands;
  await hands.pick('First hop, block');
  await page.mouse.move(700, 600);
  await hands.key('f', '2');
  await hands.shot('03-from-above');
  const before = part(await hands.map(), 'hop-1').min;
  // Press on the block itself and pull.
  const at = await hands.spot([-40, 0, -340]);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  const goal = await hands.spot([-40 + 64, 0, -340]);
  await page.mouse.move(goal.x, goal.y, { steps: 8 });
  await hands.shot('04-moving');
  await page.mouse.up();
  assert.deepEqual(part(await hands.map(), 'hop-1').min, [(before?.[0] ?? 0) + 64, -16, -376]);
  await hands.key('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft');
  assert.deepEqual(part(await hands.map(), 'hop-1').min, before);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(part(await hands.map(), 'hop-1').min, before);

  // The dot on the right side, and Escape on the way.
  const dot = await hands.spot([64, -8, -312]);
  await page.mouse.move(dot.x, dot.y);
  await page.mouse.down();
  await page.mouse.move(dot.x + 80, dot.y, { steps: 5 });
  await hands.shot('05-sizing');
  assert.notEqual((await page.locator('.ed-size').textContent()), 'Size 128 x 16 x 128');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await page.locator('.ed-size').textContent(), 'Size 128 x 16 x 128');

  await hands.key('1');
  // A box around everything selects it all.
  const corner = { x: 276, y: 54 };
  await page.keyboard.press('Escape');
  await hands.key('f');
  await hands.drag(corner, { x: 990, y: 666 });
  assert.match((await page.locator('.ed-inspector:visible h2').textContent()) ?? '', /selected$/);
  await hands.shot('06-all-selected');
  await hands.key('Escape');
  done('moved, sized and selected with the mouse');
}

/** Looks around with the right button, and flies. */
async function lookAround({ page }: Hands, { done }: Tour): Promise<void> {
  const where = 'JSON.stringify(window.editor.workspace.viewport.camera.state)';
  const before = await page.evaluate(where);
  await page.mouse.move(640, 400);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(700, 420, { steps: 4 });
  await page.keyboard.down('w');
  await page.waitForTimeout(300);
  await page.keyboard.up('w');
  await page.mouse.up({ button: 'right' });
  assert.notEqual(await page.evaluate(where), before);
  done('looked around and flew');
}

async function play(hands: Hands, { done }: Tour): Promise<void> {
  const { page } = hands;
  await hands.pick('block-2, block');
  await page.mouse.move(700, 500);
  const camera = await page.evaluate('JSON.stringify(window.editor.workspace.viewport.camera.state)');
  await hands.key('p');
  await page.locator('.hud').waitFor();
  await page.waitForFunction('document.pointerLockElement !== null');
  await hands.shot('07-playing');
  const isPast = (ahead: number): Promise<unknown> =>
    page.waitForFunction(`window.editor.workspace.playing.sandbox.player.currPos.z < ${ahead}`, undefined, { timeout: HOPS_TIMEOUT, polling: 'raf' });
  // A busy computer can press Space too late, as a person can, and then the first jump misses.
  for (let left = PLAY_TRIES - 1; ; left--) {
    await page.keyboard.down('w');
    try {
      await isPast(JUMP_AT);
      await page.keyboard.down('Space');
      // Who falls is put back, so nobody gets here without the blocks before it.
      await isPast(HOPS[1]);
      break;
    } catch (error) {
      if (left === 0) throw error;
      await page.keyboard.up('Space');
      await page.keyboard.up('w');
      await hands.key('r');
    }
  }
  await hands.shot('08-on-another-block');
  await page.waitForFunction('window.editor.workspace.playing.sandbox.run.phase === "finished"', undefined, { timeout: PLAY_TIMEOUT });
  await page.keyboard.up('Space');
  await page.keyboard.up('w');
  // Who still flies on can fall off after this, and is put back to the start.
  await hands.shot('09-finished');
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate('JSON.stringify(window.editor.workspace.viewport.camera.state)'), camera);
  assert.equal(await hands.chosen.getAttribute('id'), 'editor-thing-block-2');

  // From the camera: it looks at a block from above, so the feet land on that.
  await hands.key('Shift+P');
  await page.locator('.hud').waitFor();
  await page.waitForTimeout(400);
  assert.ok(Number.isFinite((await hands.player()).y));
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });
  done('played it to the finish, and came back to the same view');
}

async function files(tour: Tour): Promise<void> {
  const { url, done } = tour;
  const hands = await Hands.open(tour, `${url}?edit=new-kz`);
  const { page } = hands;
  await hands.ready();
  const outside = (title: string): Promise<unknown> => page.evaluate(`window.store.load('new-kz').then(({ value: { text } }) =>
    window.store.writeOutside('new-kz', text.replace(/"title": "[^"]*"/, '"title": "${title}"')))`);
  await outside('From outside');
  await page.locator('.ed-title', { hasText: 'From outside' }).waitFor();
  await hands.pick('First jump, block');
  await hands.type('Place, Y', '40');
  await outside('Changed again');
  await page.getByRole('dialog').getByText('The file was changed outside').waitFor();
  await hands.shot('10-two-versions');
  await hands.button('Keep mine').click();
  await page.locator('.ed-save[data-state="saved"]').waitFor();
  assert.equal(part(await hands.map(), 'step-1').min?.[1], 40);

  // The file changes once more while the question is open, and then again when it is answered.
  await hands.type('Place, Y', '44');
  await outside('Third');
  await page.getByRole('dialog').getByText('The file was changed outside').waitFor();
  await outside('Fourth');
  await hands.button('Take the file').click();
  await page.locator('.ed-title', { hasText: 'Fourth' }).waitFor();
  await page.locator('.ed-save[data-state="saved"]').waitFor();
  await hands.type('Place, Y', '40');
  await page.locator('.ed-save[data-state="saved"]').waitFor();
  assert.match(String(await page.evaluate("window.store.load('new-kz').then(({ value }) => value.text)")), /"title": "Fourth"/);

  // Nobody answers, and the page goes away.
  await page.evaluate('window.store.setOffline(true)');
  await hands.type('Place, Y', '56');
  await page.locator('.ed-save[data-state="failed"]').waitFor();
  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await page.getByRole('dialog').getByText('work that was not saved').waitFor();
  await hands.shot('11-after-a-crash');
  await hands.button('Go on with the copy').click();
  await hands.ready();
  assert.equal(part(await hands.map(), 'step-1').min?.[1], 56);
  await page.locator('.ed-save[data-state="saved"]').waitFor();

  // Typed, and the page goes away before Enter.
  await hands.pick('First jump, block');
  await page.getByLabel('Place, Y', { exact: true }).fill('60');
  await page.reload();
  const copy = hands.button('Go on with the copy');
  await copy.or(page.locator('.ed-page')).first().waitFor();
  if (await copy.isVisible()) await copy.click();
  await hands.ready();
  assert.equal(part(await hands.map(), 'step-1').min?.[1], 60);
  await hands.close();

  const broken = await Hands.open(tour, `${url}?edit=broken`);
  await broken.page.getByText('What is wrong').waitFor();
  await broken.shot('12-broken-file');
  const text = broken.page.getByLabel('Text of the file');
  await text.fill(`half done ${await text.inputValue()}`);
  broken.page.on('dialog', (dialog) => void dialog.accept());
  await broken.page.reload();
  await broken.button('Go on with the copy').click();
  assert.match(await text.inputValue(), /^half done /);
  await text.fill((await text.inputValue()).replace('half done ', ''));
  await text.fill((await text.inputValue()).replace('blok', 'block'));
  await broken.button('Save and open the map').click();
  await broken.ready();
  await broken.close();

  const none = await Hands.open(tour, `${url}?edit=none`);
  await none.page.getByText('Your first map').waitFor();
  await none.page.getByLabel('Surf').check();
  await none.shot('13-first-map');
  await none.button('Make the map').click();
  await none.ready();
  assert.equal((await none.map()).title, 'My map');
  await none.close();
  done('files that change, break, go missing or can not be saved');
}

/** The graphics of a computer can start again while a page is open. The picture has to be the same after it. */
async function newGraphics(tour: Tour): Promise<void> {
  const hands = await (await Hands.open(tour, `${tour.url}?edit=new-bhop`)).ready();
  const { page } = hands;
  const picture = page.locator('.editor-picture');
  await page.mouse.move(2, 2);
  await page.waitForTimeout(GRAPHICS_WAIT);
  const before = await picture.screenshot();
  await page.evaluate(`(async () => {
    const graphics = document.querySelector('.editor-picture').getContext('webgl2').getExtension('WEBGL_lose_context');
    graphics.loseContext();
    await new Promise((settle) => setTimeout(settle, ${GRAPHICS_WAIT}));
    graphics.restoreContext();
    await new Promise((settle) => setTimeout(settle, ${GRAPHICS_WAIT}));
  })()`);
  const after = await picture.screenshot({ path: join(tour.shots, '18-new-graphics.png') });
  assert.ok(before.equals(after), 'The picture is another one after the graphics started again.');
  await hands.page.context().close();
  tour.done('the picture came back after the graphics started again');
}

function middle(values: readonly number[], part_: number): string {
  const sorted = values.toSorted((a, b) => a - b);
  return `${(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part_))] ?? 0).toFixed(1)} ms`;
}

/** Pulls one block around in a large map and counts what every frame takes. */
async function measure(tour: Tour): Promise<void> {
  const { url } = tour;
  const hands = await Hands.open(tour, `${url}?edit=${DRAG.map}`, SIZES.large);
  const { page } = hands;
  await hands.ready();
  await page.getByLabel('Find by name, id or kind').fill('field-113');
  await hands.pick('field-113, block');
  await page.mouse.move(900, 500);
  await hands.key('f');
  await page.waitForTimeout(300);
  await hands.shot('14-thousand-parts');
  const map = await hands.map();
  const start = part(map, 'field-113').min;
  const [left = 0, bottom = 0, front = 0] = start ?? [];
  const from = await hands.spot([left + 20, bottom + 16, front + 20]);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.evaluate(`(() => {
    const seen = { gaps: [], work: [] };
    let last = performance.now();
    const { viewport } = window.editor.workspace;
    const look = (now) => {
      seen.gaps.push(now - last);
      seen.work.push(viewport.workMs);
      last = now;
      if (window.isMeasuring) requestAnimationFrame(look);
    };
    window.isMeasuring = true;
    window.seenFrames = seen;
    requestAnimationFrame(look);
  })()`);
  for (let step = 0; step < DRAG.steps; step++) {
    // Not whole turns, so that it ends somewhere else than it began.
    const angle = (step / DRAG.steps) * Math.PI * 3;
    await page.mouse.move(from.x + Math.sin(angle) * 260, from.y + (1 - Math.cos(angle)) * 130);
    await page.waitForTimeout((DRAG.seconds * 1000) / DRAG.steps);
  }
  const { gaps, work } = framesSchema.parse(await page.evaluate('((window.isMeasuring = false), window.seenFrames)'));
  await page.mouse.up();
  const drop = z.number().parse(await page.evaluate('new Promise((settle) => requestAnimationFrame(() => requestAnimationFrame(() => settle(window.editor.workspace.viewport.workMs))))'));
  assert.notDeepEqual(part(await hands.map(), 'field-113').min, start);
  await hands.shot('15-thousand-parts-moved');
  await hands.close();
  console.log(`    ${map.parts.length} parts, ${gaps.length} frames of a drag at 1920 x 1080`);
  console.log(`    script in a frame: middle ${middle(work, 0.5)}, 95 of 100 under ${middle(work, 0.95)}, longest ${middle(work, 1)}`);
  console.log(`    between frames:    middle ${middle(gaps, 0.5)}, 95 of 100 under ${middle(gaps, 0.95)}, longest ${middle(gaps, 1)}`);
  console.log(`    letting go, with the shadows: ${drop.toFixed(1)} ms`);
}

/** One map from the first look to the finish. */
async function course(tour: Tour): Promise<void> {
  const { url, done, canPlay } = tour;
  const hands = await (await Hands.open(tour, `${url}?edit=new-bhop`)).ready();
  await build(hands, tour);
  await pull(hands, tour);
  await lookAround(hands, tour);
  await hands.key('ControlOrMeta+s');
  await hands.page.locator('.ed-save[data-state="saved"]').waitFor();
  const saved = await hands.map();
  await hands.page.reload();
  await hands.ready();
  assert.deepEqual(await hands.map(), saved);
  done('saved, and there again after a reload');
  if (canPlay) await play(hands, tour);
  await hands.page.setViewportSize(SIZES.large);
  await hands.shot('16-large');
  await hands.key('?');
  await hands.shot('17-keys');
  await hands.close();
}

/** Neither half needs the other one. */
const PARTS: Readonly<Record<string, readonly ((tour: Tour) => Promise<void>)[]>> = {
  maps: [course, files, newGraphics, fromNothing],
  checks: [precise, movers, check, publish],
};

function wantedParts(): readonly string[] {
  if (wanted.part === undefined) return Object.keys(PARTS);
  if (!Object.hasOwn(PARTS, wanted.part)) throw new Error(`--part takes ${Object.keys(PARTS).join(' or ')}. It was "${wanted.part}".`);
  return [wanted.part];
}

const parts = wantedParts();

/** One page at a time: the game ends when another window takes the keyboard. */
async function everything(tour: Tour): Promise<void> {
  for (const work of parts.flatMap((name) => PARTS[name] ?? [])) {
    // oxlint-disable-next-line no-await-in-loop
    await work(tour);
  }
}

async function inBrowser(name: BrowserName, url: string, work: (tour: Tour) => Promise<void>): Promise<void> {
  const shots = join(folder, name);
  await mkdir(shots, { recursive: true });
  const browser = await open(name);
  try {
    const canPlay = await canLock(browser, url);
    if (!canPlay) console.log(`--  ${name} ${browser.version()} gives no page the mouse here, so nothing is played in it`);
    await work({ browser, url, shots, canPlay, done: (what) => say(`${name}: ${what}`) });
  } finally {
    await browser.close();
  }
}

const server = await createServer({ logLevel: 'warn', server: { host: '127.0.0.1', port: 0 } });
try {
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  assert.ok(url, 'The server has no address.');
  const names = wantedBrowsers(wanted.browsers === undefined ? [] : [`--${BROWSERS_FLAG}`, wanted.browsers]);
  await Promise.all(names.map((name) => inBrowser(name, url, everything)));
  // Alone, or the others would be in the numbers.
  if (names.includes('chromium') && parts.includes('checks')) await inBrowser('chromium', url, measure);
  say(`all of ${parts.join(' and ')}. Pictures in ${folder}`);
} finally {
  await server.close();
}
