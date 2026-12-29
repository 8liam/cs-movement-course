/**
 * Publishes maps with mouse and keyboard. Everything that would go to GitHub is answered here, so nothing is ever
 * asked of it or sent there. What counts is the address that is opened, and what the dialog says before and after.
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { z } from 'zod';
import { SIZES } from './editor-tour.config.ts';
import { fits as topFits } from './check.ts';
import { Hands } from './hands.ts';
import type { Tour } from './hands.ts';
import { GITHUB, LARGE_MAP, LOGIN, NOT_THERE, PHONE, RAW, REPOSITORY } from './publish.config.ts';

/** The files of the maps repository, by their path. Null while there is no network. */
interface Pretended {
  files: Record<string, string> | null;
  /** The pages of GitHub that were opened. */
  readonly opened: string[];
}

async function open(tour: Tour, map: string, size: { readonly width: number; readonly height: number } = SIZES.usual, extra = ''): Promise<{ readonly hands: Hands; readonly github: Pretended }> {
  const hands = await Hands.open(tour, 'about:blank', size);
  const github: Pretended = { files: {}, opened: [] };
  const context = hands.page.context();
  await context.route(/^https:\/\/([\w-]+\.)*(github|githubusercontent)\.com\//, async (route) => {
    const address = route.request().url();
    if (!address.startsWith(RAW)) {
      github.opened.push(address);
      await route.fulfill({ contentType: 'text/html', body: '<title>GitHub</title>' });
      return;
    }
    if (github.files === null) {
      await route.abort('internetdisconnected');
      return;
    }
    const body = github.files[address.slice(RAW.length)];
    await route.fulfill({ status: body === undefined ? 404 : 200, headers: { 'access-control-allow-origin': '*' }, body: body ?? '404: Not Found' });
  });
  await hands.page.goto(`${tour.url}?edit=${map}&board=${REPOSITORY}&checker=pretend${extra}`);
  await hands.ready();
  return { hands, github };
}

async function close(hands: Hands): Promise<void> {
  const others = hands.errors.filter((message) => !NOT_THERE.test(message));
  hands.errors.splice(0, hands.errors.length, ...others);
  await hands.close();
}

/** Presses the button, and gives the page of GitHub that came up. It is closed again. */
async function send(hands: Hands, { opened }: Pretended, name: string): Promise<URL> {
  const before = opened.length;
  const coming = hands.page.context().waitForEvent('page');
  await hands.button(name).click();
  const page: Page = await coming;
  await page.waitForLoadState();
  await page.close();
  assert.equal(opened.length, before + 1);
  return new URL(opened[before] ?? '');
}

function text(hands: Hands): Promise<string> {
  return hands.page.evaluate("window.store.list().then(({ value: [{ id }] }) => window.store.load(id)).then(({ value }) => value.text)").then((value) => z.string().parse(value));
}

/** Nothing in the dialog is cut off at the side. */
async function fits(hands: Hands): Promise<void> {
  assert.equal(await hands.page.evaluate("(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth)(document.querySelector('.ed-publish'))"), true);
}

async function firstTime(tour: Tour): Promise<void> {
  const { hands, github } = await open(tour, 'new-bhop');
  const { page } = hands;
  assert.deepEqual(github.opened, []);
  await hands.key('u');
  await page.getByText('Nobody finished it in this browser yet').waitFor();
  await hands.shot('80-publish-first');
  await fits(hands);
  assert.equal(await page.evaluate('document.activeElement.id'), 'editor-publish-login');
  await page.keyboard.press('Enter');
  await page.getByText('Type your name on GitHub.').waitFor();
  await page.keyboard.type('some one');
  await page.getByText('A name on GitHub has letters').waitFor();
  await hands.shot('81-publish-wrong-name');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Some-One');
  await page.getByText('Not published yet.').waitFor();
  await page.getByText(`https://cs-movement.unsurf.sh/maps/${LOGIN}/new-bhop`).waitFor();
  await hands.shot('82-publish-ready');

  const { origin, pathname, searchParams } = await send(hands, github, 'Publish on GitHub');
  assert.equal(origin + pathname, `${GITHUB}new/main`);
  assert.deepEqual(Object.fromEntries(searchParams), { filename: `maps/${LOGIN}/new-bhop.json`, value: await text(hands) });
  await page.getByText('Now on GitHub').waitFor();
  await hands.shot('83-publish-steps');
  await fits(hands);
  const again = await page.getByRole('link', { name: 'Open GitHub again' }).getAttribute('href');
  assert.equal(new URL(again ?? '').searchParams.get('value'), searchParams.get('value'));
  assert.equal((await send(hands, github, 'Update it instead')).href, `${GITHUB}edit/main/maps/${LOGIN}/new-bhop.json`);

  // The dialog knows later that something is on its way, and who it is.
  await hands.key('Escape');
  await hands.button('Publish').click();
  await page.getByText('You opened GitHub for this map').waitFor();
  await hands.shot('84-publish-on-its-way');
  await page.reload();
  await hands.ready();
  await hands.key('u');
  assert.equal(await page.getByLabel('Your name on GitHub').inputValue(), LOGIN);
  await page.getByText('Not published yet.').waitFor();
  await close(hands);
  tour.done('published a new map, with its text in the address');
}

async function updated(tour: Tour): Promise<void> {
  const { hands, github } = await open(tour, 'new-bhop');
  const { page } = hands;
  const there = await text(hands);
  github.files = { [`maps/${LOGIN}/new-bhop.json`]: there, 'maps.json': JSON.stringify({ version: 1, maps: [{ map: `${LOGIN}/new-bhop` }, { map: `${LOGIN}/old-hops` }] }) };
  await hands.key('u');
  await page.getByLabel('Your name on GitHub').fill(LOGIN);
  await page.getByText('there is nothing to send').waitFor();
  assert.equal(await hands.button('Update on GitHub').isDisabled(), true);
  await hands.shot('85-publish-same');

  await page.getByLabel('Name of the file').fill('hops');
  await hands.button('old-hops').waitFor();
  await hands.shot('86-publish-others');
  await page.getByLabel('Name of the file').fill('new-bhop');
  await page.getByText('there is nothing to send').waitFor();

  await hands.key('Escape', 'Escape');
  await hands.pick('First hop, block');
  await hands.type('Place, X', '-60');
  await hands.leaveField();
  await hands.key('u');
  await page.getByText('becomes a new version').waitFor();
  await hands.shot('87-publish-update');
  const { href } = await send(hands, github, 'Update on GitHub');
  assert.equal(href, `${GITHUB}edit/main/maps/${LOGIN}/new-bhop.json`);
  await page.getByText('Select all of it').waitFor();
  await hands.shot('88-publish-update-steps');
  if (tour.browser.browserType().name() === 'chromium') assert.match(z.string().parse(await page.evaluate('navigator.clipboard.readText()')), /"min": \[-60/);
  await close(hands);
  tour.done('updated a map that is there, through the clipboard');
}

async function notReady(tour: Tour): Promise<void> {
  const { hands, github } = await open(tour, 'new-bhop', SIZES.small);
  const { page } = hands;
  github.files = null;
  await hands.pick('finish, finish zone');
  await hands.key('Delete');
  await topFits(hands);
  await hands.key('u');
  await page.getByLabel('Your name on GitHub').fill(LOGIN);
  await page.getByText('GitHub does not answer').waitFor();
  await hands.shot('89-publish-no-finish-offline');
  assert.equal(await hands.button('Publish on GitHub').isDisabled(), true);
  await hands.button('Draw a finish').click();
  assert.equal(await page.locator('.ed-publish').isVisible(), false);
  assert.equal(await page.evaluate('window.editor.workspace.viewport.tools.current.id'), 'zone-finish');
  await hands.key('Escape', 'ControlOrMeta+z', 'u');
  await page.getByText('GitHub does not answer').waitFor();
  assert.equal((await send(hands, github, 'Publish on GitHub')).pathname, `/${REPOSITORY}/new/main`);
  await close(hands);
  tour.done('went from the dialog to a missing finish, and published without an answer from GitHub');
}

/** A map that is too long for an address, in a browser that does not let it into the clipboard. */
async function byHand(tour: Tour): Promise<void> {
  const { hands, github } = await open(tour, LARGE_MAP, PHONE);
  const { page } = hands;
  await page.evaluate("window.editor.workspace.run('publish')");
  await page.getByLabel('Your name on GitHub').fill(LOGIN);
  await page.getByLabel('Name of the file').fill('forty');
  await page.getByText('Not published yet.').waitFor();
  await hands.shot('90-publish-phone');
  await fits(hands);
  const { search } = await send(hands, github, 'Publish on GitHub');
  assert.equal(search, `?filename=maps/${LOGIN}/forty.json`);
  await page.getByText('Click into the large empty field').waitFor();
  await hands.shot('91-publish-long-phone');
  await fits(hands);

  await hands.button('Back').click();
  await page.evaluate("navigator.clipboard.writeText = () => Promise.reject(new Error('no'))");
  await hands.button('Publish on GitHub').click();
  await page.getByText('The browser did not allow copying').waitFor();
  assert.equal(github.opened.length, 1);
  assert.equal(await page.getByLabel('Text of the file').inputValue(), await text(hands));
  await page.setViewportSize(SIZES.usual);
  await hands.shot('92-publish-by-hand');
  await close(hands);
  tour.done('sent a long map through the clipboard, and by hand where there is none');
}

export async function publish(tour: Tour): Promise<void> {
  await firstTime(tour);
  await updated(tour);
  await notReady(tour);
  await byHand(tour);
  // Whoever turned the leaderboard off sees no button, and the key does nothing.
  const hands = await (await Hands.open(tour, `${tour.url}?edit=new-bhop`)).ready();
  await hands.key('u');
  assert.equal(await hands.button('Publish').count() + await hands.page.locator('.ed-publish').count(), 0);
  await hands.close();
}
