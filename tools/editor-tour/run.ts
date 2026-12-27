/**
 * Uses the editor as a person would, with the mouse and the keyboard of a real browser: builds a small
 * course, saves it, loads the page again, plays it, and goes through everything that can go wrong with files.
 * Takes pictures on the way. The page is only read, never told what to do.
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, Locator, Page } from 'playwright-core';
import { createServer } from 'vite';
import { z } from 'zod';
import { newestCached } from '../browsers/find-browser.ts';
import { BROWSER_ARGS, CHANNEL, DRAG, FINISH_BY, HOPS, JUMP_AT, HOP_X, PAGE_TIMEOUT, PLAY_TIMEOUT, SHOTS_FOLDER, SIZES } from './editor-tour.config.ts';

const [folder = join(tmpdir(), SHOTS_FOLDER)] = process.argv.slice(2);
const shots = resolve(folder);
const startedAt = performance.now();

function done(what: string): void {
  console.log(`ok  ${((performance.now() - startedAt) / 1000).toFixed(1).padStart(5)} s  ${what}`);
}

async function launchFull(): Promise<Browser> {
  const options = { channel: CHANNEL, args: BROWSER_ARGS };
  try {
    return await chromium.launch(options);
  } catch (error) {
    const executablePath = newestCached(chromium);
    if (executablePath === null) throw error;
    return chromium.launch({ args: BROWSER_ARGS, executablePath });
  }
}

const partSchema = z.object({ id: z.string(), type: z.string(), min: z.tuple([z.number(), z.number(), z.number()]).optional() });
const mapSchema = z.object({ title: z.string(), parts: z.array(partSchema), zones: z.array(partSchema) });
type SeenMap = z.infer<typeof mapSchema>;
const placeSchema = z.object({ x: z.number(), y: z.number(), z: z.number(), onGround: z.boolean(), phase: z.string() });
const spotSchema = z.object({ x: z.number(), y: z.number() });
const framesSchema = z.object({ gaps: z.array(z.number()), work: z.array(z.number()) });

/** One open page of the editor, and hands on it. */
class Hands {
  readonly page: Page;
  readonly errors: string[] = [];

  private constructor(page: Page) {
    this.page = page;
    page.setDefaultTimeout(PAGE_TIMEOUT);
    page.on('pageerror', (error) => this.errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') this.errors.push(message.text());
    });
  }

  static async open(browser: Browser, url: string, size: { readonly width: number; readonly height: number } = SIZES.small): Promise<Hands> {
    const context = await browser.newContext({ viewport: size, permissions: ['clipboard-read', 'clipboard-write'] });
    const hands = new Hands(await context.newPage());
    await hands.page.goto(url);
    return hands;
  }

  async ready(): Promise<this> {
    await this.page.locator('.ed-page').waitFor();
    await this.page.waitForFunction('document.querySelector(".ed-place")?.textContent !== ""');
    return this;
  }

  async shot(name: string): Promise<void> {
    await this.page.waitForTimeout(200);
    await this.page.screenshot({ path: join(shots, `${name}.png`) });
  }

  button(name: string): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }

  /** Types a number into a field, the way it is done after looking at it. */
  async type(label: string, text: string): Promise<void> {
    await this.page.getByLabel(label, { exact: true }).click();
    await this.page.keyboard.press('ControlOrMeta+a');
    await this.page.keyboard.type(text);
    await this.page.keyboard.press('Enter');
  }

  async key(...keys: readonly string[]): Promise<void> {
    for (const key of keys) await this.page.keyboard.press(key);
  }

  /** What the list of the map shows as selected. The options of a menu are options too. */
  get chosen(): Locator {
    return this.page.locator('[role="option"][aria-selected="true"]');
  }

  /** Clicks into nothing, so that the keys mean the map again. */
  async leaveField(): Promise<void> {
    await this.page.keyboard.press('Escape');
  }

  async pick(name: string): Promise<void> {
    await this.page.getByRole('option', { name }).first().click();
  }

  async drag(from: { readonly x: number; readonly y: number }, to: { readonly x: number; readonly y: number }): Promise<void> {
    await this.page.mouse.move(from.x, from.y);
    await this.page.mouse.down();
    await this.page.mouse.move(to.x, to.y, { steps: 8 });
    await this.page.mouse.up();
  }

  async map(): Promise<SeenMap> {
    return mapSchema.parse(await this.page.evaluate('window.editor.workspace.editor.map'));
  }

  /** Where a point of the map is on the page. */
  async spot(point: readonly number[]): Promise<{ readonly x: number; readonly y: number }> {
    return spotSchema.parse(await this.page.evaluate(`(() => {
      const { viewport } = window.editor.workspace;
      const { x, y } = viewport.camera.project(${JSON.stringify(point)});
      const { left, top } = viewport.root.getBoundingClientRect();
      return { x: x + left, y: y + top };
    })()`));
  }

  async player(): Promise<z.infer<typeof placeSchema>> {
    return placeSchema.parse(await this.page.evaluate(`(() => {
      const { player: { currPos: { x, y, z }, onGround }, run: { phase } } = window.editor.workspace.playing.sandbox;
      return { x, y, z, onGround, phase };
    })()`));
  }

  async close(): Promise<void> {
    assert.deepEqual(this.errors, []);
    await this.page.context().close();
  }
}

function part(map: SeenMap, id: string): z.infer<typeof partSchema> {
  const found = map.parts.find((entry) => entry.id === id);
  assert.ok(found, `There is no part ${id}.`);
  return found;
}

async function build(hands: Hands): Promise<void> {
  const { page } = hands;
  await hands.shot('01-first-look');
  await hands.pick('finish, finish zone');
  await page.getByRole('option', { name: 'Finish, block' }).click({ modifiers: ['ControlOrMeta'] });
  assert.equal(await hands.chosen.count(), 2);
  await hands.type('Move by, Z', String(FINISH_BY));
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

async function pull(hands: Hands): Promise<void> {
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
  const goal = await hands.spot([-40 + 70, 0, -340]);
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
  const corner = { x: 262, y: 54 };
  await page.keyboard.press('Escape');
  await hands.key('f');
  await hands.drag(corner, { x: 1000, y: 680 });
  assert.match((await page.locator('.ed-inspector:visible h2').textContent()) ?? '', /selected$/);
  await hands.shot('06-all-selected');
  await hands.key('Escape');
  done('moved, sized and selected with the mouse');
}

/** Looks around with the right button, and flies. */
async function lookAround({ page }: Hands): Promise<void> {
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

async function play(hands: Hands): Promise<void> {
  const { page } = hands;
  await hands.pick('block-2, block');
  await page.mouse.move(700, 500);
  const camera = await page.evaluate('JSON.stringify(window.editor.workspace.viewport.camera.state)');
  await hands.key('Shift+P');
  await page.locator('.hud').waitFor();
  await page.waitForFunction('document.pointerLockElement !== null');
  await hands.shot('07-playing');
  const isPast = (ahead: number): Promise<unknown> =>
    page.waitForFunction(`window.editor.workspace.playing.sandbox.player.currPos.z < ${ahead}`, undefined, { timeout: PLAY_TIMEOUT, polling: 'raf' });
  await page.keyboard.down('w');
  await isPast(JUMP_AT);
  await page.keyboard.down('Space');
  // Who falls is put back, so nobody gets here without the blocks before it.
  await isPast(HOPS[1]);
  await hands.shot('08-on-another-block');
  await page.waitForFunction('window.editor.workspace.playing.sandbox.run.phase === "finished"', undefined, { timeout: PLAY_TIMEOUT });
  await page.keyboard.up('Space');
  await page.keyboard.up('w');
  await hands.shot('09-finished');
  assert.equal((await hands.player()).phase, 'finished');
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate('JSON.stringify(window.editor.workspace.viewport.camera.state)'), camera);
  assert.equal(await hands.chosen.getAttribute('id'), 'editor-thing-block-2');

  // From the camera: it looks at a block from above, so the feet land on that.
  await hands.key('p');
  await page.locator('.hud').waitFor();
  await page.waitForTimeout(400);
  assert.ok(Number.isFinite((await hands.player()).y));
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });
  done('played it to the finish, and came back to the same view');
}

async function files(browser: Browser, url: string): Promise<void> {
  const hands = await Hands.open(browser, `${url}?edit=new-kz`);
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
  await hands.close();

  const broken = await Hands.open(browser, `${url}?edit=broken`);
  await broken.page.getByText('What is wrong').waitFor();
  await broken.shot('12-broken-file');
  const text = broken.page.getByLabel('Text of the file');
  await text.fill((await text.inputValue()).replace('blok', 'block'));
  await broken.button('Save and open the map').click();
  await broken.ready();
  await broken.close();

  const none = await Hands.open(browser, `${url}?edit=none`);
  await none.page.getByText('Your first map').waitFor();
  await none.page.getByLabel('Surf').check();
  await none.shot('13-first-map');
  await none.button('Make it').click();
  await none.ready();
  assert.equal((await none.map()).title, 'My map');
  await none.close();
  done('files that change, break, go missing or can not be saved');
}

function middle(values: readonly number[], part_: number): string {
  const sorted = values.toSorted((a, b) => a - b);
  return `${(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part_))] ?? 0).toFixed(1)} ms`;
}

/** Pulls one block around in a large map and counts what every frame takes. */
async function measure(browser: Browser, url: string): Promise<void> {
  const hands = await Hands.open(browser, `${url}?edit=${DRAG.map}`, SIZES.large);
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
async function course(browser: Browser, url: string): Promise<void> {
  const hands = await (await Hands.open(browser, `${url}?edit=new-bhop`)).ready();
  await build(hands);
  await pull(hands);
  await lookAround(hands);
  await hands.key('ControlOrMeta+s');
  await hands.page.locator('.ed-save[data-state="saved"]').waitFor();
  const saved = await hands.map();
  await hands.page.reload();
  await hands.ready();
  assert.deepEqual(await hands.map(), saved);
  done('saved, and there again after a reload');
  await play(hands);
  await hands.page.setViewportSize(SIZES.large);
  await hands.shot('16-large');
  await hands.key('?');
  await hands.shot('17-keys');
  await hands.close();
}

await mkdir(shots, { recursive: true });
const server = await createServer({ logLevel: 'warn', server: { host: '127.0.0.1', port: 0 } });
let browser: Browser | null = null;
try {
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  assert.ok(url, 'The server has no address.');
  browser = await launchFull();
  await Promise.all([course(browser, url), files(browser, url)]);
  // Alone, or the others would be in the numbers.
  await measure(browser, url);
  done(`all of it. Pictures in ${shots}`);
} finally {
  await browser?.close();
  await server.close();
}
