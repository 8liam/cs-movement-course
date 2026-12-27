/** What every tour of the editor needs: a real browser, a page with the editor, and hands on it. */
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, Locator, Page } from 'playwright-core';
import { z } from 'zod';
import { newestCached } from '../browsers/find-browser.ts';
import { BROWSER_ARGS, CHANNEL, GRIP, PAGE_TIMEOUT, SHOTS_FOLDER, SIZES } from './editor-tour.config.ts';

const [folder = join(tmpdir(), SHOTS_FOLDER)] = process.argv.slice(2);
export const shots = resolve(folder);
const startedAt = performance.now();

export function done(what: string): void {
  console.log(`ok  ${((performance.now() - startedAt) / 1000).toFixed(1).padStart(5)} s  ${what}`);
}

export async function launchFull(): Promise<Browser> {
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
export const mapSchema = z.object({ title: z.string(), parts: z.array(partSchema), zones: z.array(partSchema) });
export type SeenMap = z.infer<typeof mapSchema>;
const placeSchema = z.object({ x: z.number(), y: z.number(), z: z.number(), onGround: z.boolean(), phase: z.string() });
const spotSchema = z.object({ x: z.number(), y: z.number() });

/** One open page of the editor, and hands on it. */
export class Hands {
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

  /** A pixel where a handle of what is selected is the one that a click gets, found the way an eye finds it. */
  async grip(id: string): Promise<{ readonly x: number; readonly y: number }> {
    const found: unknown = await this.page.evaluate(`(() => {
      const { viewport } = window.editor.workspace;
      const handles = viewport.tools.handles();
      const handle = handles.find((entry) => entry.id === ${JSON.stringify(id)});
      if (handle === undefined) return null;
      const { left, top } = viewport.root.getBoundingClientRect();
      const { width, height } = viewport.camera.size;
      const reach = ${GRIP.reach};
      let best = null;
      for (let y = 0; y < height; y += ${GRIP.step}) {
        for (let x = 0; x < width; x += ${GRIP.step}) {
          const gap = handle.distance({ x, y });
          if (gap > reach || (best !== null && gap >= best.gap)) continue;
          if (handles.some((other) => other !== handle && other.rank >= handle.rank && other.distance({ x, y }) <= reach)) continue;
          best = { x: x + left, y: y + top, gap };
        }
      }
      return best;
    })()`);
    assert.ok(found, `The handle ${id} can not be reached.`);
    return spotSchema.parse(found);
  }

  /** Pulls a handle by so many pixels, with a picture on the way. */
  async pullHandle(id: string, dx: number, dy: number, picture: string): Promise<void> {
    const { x, y } = await this.grip(id);
    await this.page.mouse.move(x, y);
    await this.page.mouse.down();
    await this.page.mouse.move(x + dx, y + dy, { steps: 12 });
    await this.shot(picture);
    await this.page.mouse.up();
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

export function part(map: SeenMap, id: string): z.infer<typeof partSchema> {
  const found = map.parts.find((entry) => entry.id === id);
  assert.ok(found, `There is no part ${id}.`);
  return found;
}
