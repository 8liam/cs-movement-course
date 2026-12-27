import assert from 'node:assert/strict';
import { join } from 'node:path';
import type { Browser, Locator, Page } from 'playwright-core';
import { z } from 'zod';
import { PAGE_TIMEOUT, SIZES } from './editor-tour.config.ts';

/** One browser, and what it goes through. */
export interface Tour {
  readonly browser: Browser;
  /** The address of the playground. */
  readonly url: string;
  /** Where its pictures go. */
  readonly shots: string;
  /** Can a page have the mouse to itself? Without that nothing can be played. */
  readonly canPlay: boolean;
  readonly done: (what: string) => void;
}

const textSchema = z.object({ id: z.string(), text: z.string() });
const partSchema = z.object({ id: z.string(), type: z.string(), min: z.tuple([z.number(), z.number(), z.number()]).optional() });
const mapSchema = z.object({ title: z.string(), parts: z.array(partSchema), zones: z.array(partSchema), signs: z.array(textSchema) });
export type SeenMap = z.infer<typeof mapSchema>;
const placeSchema = z.object({ x: z.number(), y: z.number(), z: z.number(), onGround: z.boolean(), phase: z.string() });
const spotSchema = z.object({ x: z.number(), y: z.number() });

/** One open page of the editor, and hands on it. */
export class Hands {
  readonly page: Page;
  readonly errors: string[] = [];

  private readonly shots: string;

  private constructor(page: Page, shots: string) {
    this.page = page;
    this.shots = shots;
    page.setDefaultTimeout(PAGE_TIMEOUT);
    page.on('pageerror', (error) => this.errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') this.errors.push(message.text());
    });
  }

  static async open({ browser, shots }: Tour, url: string, size: { readonly width: number; readonly height: number } = SIZES.small): Promise<Hands> {
    // The others have no such permissions, and copy without them when a key was pressed.
    const permissions = browser.browserType().name() === 'chromium' ? ['clipboard-read', 'clipboard-write'] : [];
    const context = await browser.newContext({ viewport: size, permissions });
    const hands = new Hands(await context.newPage(), shots);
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
    await this.page.screenshot({ path: join(this.shots, `${name}.png`) });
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

export function part(map: SeenMap, id: string): z.infer<typeof partSchema> {
  const found = map.parts.find((entry) => entry.id === id);
  assert.ok(found, `There is no part ${id}.`);
  return found;
}
