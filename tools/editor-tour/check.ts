/**
 * "Check map", first with the real search on a map for beginners, then with an engine that only pretends to
 * search. The runs of that one are real too: a script plays the map. With it, all that the panel can say comes up
 * quickly. How well the real one searches is measured by `npm run e2e:check`.
 */
import assert from 'node:assert/strict';
import { z } from 'zod';
import { CHECK_WAIT, FIRST_JUMP, HOP_AWAY, LONG_TITLE, SEARCH_WAIT, STAGE } from './check.config.ts';
import { LOCK_SPOT, PLAY_TIMEOUT, SIZES } from './editor-tour.config.ts';
import { Hands } from './hands.ts';
import type { Tour } from './hands.ts';

const PLAYING = 'window.editor.workspace.playing';

async function stands(hands: Hands, short: string, timeout: number = CHECK_WAIT): Promise<void> {
  await hands.page.getByRole('button', { name: `Check map: ${short}`, exact: true }).waitFor({ timeout });
}

/** Nothing at the top lies on anything else or is cut off. */
export async function fits(hands: Hands): Promise<void> {
  const trouble = z.array(z.string()).parse(await hands.page.evaluate(`(() => {
    const top = document.querySelector('.ed-top');
    const nodes = [...top.querySelectorAll('.ed-title, .ed-button')].filter((node) => node.closest('.ed-flyout-box') === null && node.getBoundingClientRect().width > 0);
    const boxes = nodes.map((node) => ({ name: node.className + ' ' + node.textContent, box: node.getBoundingClientRect() }));
    const wrong = boxes.flatMap(({ name, box }, index) => {
      const next = boxes[index + 1];
      return box.right > innerWidth || box.height > 32 || (next !== undefined && box.right > next.box.left + 1.5) ? [name] : [];
    });
    const title = document.querySelector('.ed-title');
    if (title.getBoundingClientRect().width < 24) wrong.push('The title is gone.');
    return wrong;
  })()`));
  assert.deepEqual(trouble, []);
}

/** Runs from where the player is put and hops from `jump` on. */
async function finish(hands: Hands, jump: number = FIRST_JUMP): Promise<void> {
  const { page } = hands;
  const until = (what: string): Promise<unknown> => page.waitForFunction(what, undefined, { timeout: PLAY_TIMEOUT, polling: 'raf' });
  await page.locator('.hud').waitFor();
  await page.waitForFunction('document.pointerLockElement !== null');
  await until(`${PLAYING}.sandbox.player.onGround`);
  await page.keyboard.down('w');
  await until(`${PLAYING}.sandbox.player.currPos.z < ${jump}`);
  await page.keyboard.down('Space');
  await until(`${PLAYING}.sandbox.run.phase === "finished"`);
  await page.keyboard.up('Space');
  await page.keyboard.up('w');
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });
}

async function forReal(tour: Tour): Promise<void> {
  const hands = await (await Hands.open(tour, `${tour.url}?edit=new-bhop`, SIZES.usual)).ready();
  const { page } = hands;
  await hands.key('b');
  await hands.button('Let the bot try').click();
  await stands(hands, 'Done by the bot', SEARCH_WAIT);
  await hands.button('Watch the bot').click();
  await page.getByText('WATCHING THE BOT').waitFor();
  await page.waitForFunction(`${PLAYING}.sandbox.run.phase === "finished"`, undefined, { timeout: PLAY_TIMEOUT, polling: 'raf' });
  await hands.shot('59-the-real-bot');
  await page.locator('.hud').waitFor({ state: 'detached' });
  await hands.button('How hard is it?').click();
  await stands(hands, 'Measuring');
  await hands.button('Stop').click();
  await stands(hands, 'Done by the bot');
  await hands.close();
  tour.done('the real search found a way, and its run got to the finish');
}

async function stopped(tour: Tour): Promise<void> {
  const hands = await (await Hands.open(tour, `${tour.url}?edit=new-bhop&checker=slow`, SIZES.usual)).ready();
  await hands.key('b');
  await hands.button('Let the bot try').click();
  await stands(hands, 'Checking');
  await hands.shot('61-checking');
  await hands.button('Stop').click();
  await stands(hands, 'Not checked');
  await hands.button('Let the bot try').waitFor();
  await hands.key('Escape');

  // A press in the help keeps it open, and one beside it closes it.
  const { page } = hands;
  const help = page.getByRole('dialog', { name: 'Help' });
  await hands.button('Help').click();
  await help.getByText('Start with these').click();
  assert.equal(await help.isVisible(), true);
  await page.mouse.click(LOCK_SPOT, LOCK_SPOT);
  await help.waitFor({ state: 'hidden' });
  // Nothing at the top goes away or is cut off beside a long title on a small screen.
  await page.setViewportSize(SIZES.small);
  await hands.type('Title', LONG_TITLE);
  await page.locator('.ed-title', { hasText: LONG_TITLE }).waitFor();
  await fits(hands);
  await hands.close();
}

async function byTheBot(tour: Tour): Promise<void> {
  const hands = await (await Hands.open(tour, `${tour.url}?edit=new-bhop&checker=pretend`, SIZES.usual)).ready();
  const { page } = hands;
  await stands(hands, 'Not checked');
  await fits(hands);
  await hands.key('b');
  await hands.shot('60-not-checked');
  assert.equal(await page.evaluate('document.activeElement.textContent'), 'Let the bot try');

  await hands.key('Enter');
  await stands(hands, 'Done by the bot');
  await hands.shot('62-done-by-the-bot');
  await fits(hands);

  const camera = await page.evaluate('JSON.stringify(window.editor.workspace.viewport.camera.state)');
  await hands.button('Watch the bot').click();
  await page.getByText('WATCHING THE BOT').waitFor();
  await page.waitForFunction(`${PLAYING}.sandbox.player.currPos.z < ${FIRST_JUMP}`, undefined, { polling: 'raf' });
  await hands.shot('63-watching-the-bot');
  // It ends by itself.
  await page.locator('.hud').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate('JSON.stringify(window.editor.workspace.viewport.camera.state)'), camera);
  assert.equal(await page.evaluate('document.activeElement.textContent'), 'Watch the bot');
  await hands.key('Enter');
  await page.getByText('WATCHING THE BOT').waitFor();
  await hands.key('r', 'Escape');
  await page.locator('.hud').waitFor({ state: 'detached' });
  tour.done('checked and watched the bot');

  await hands.button('How hard is it?').click();
  await stands(hands, 'Measuring');
  await hands.shot('64-measuring');
  await page.getByText('43 of 50 tries').waitFor({ timeout: CHECK_WAIT });
  await hands.shot('65-how-hard');
  await hands.key('Escape');

  await hands.pick('First hop, block');
  const x = page.getByLabel('Place, X', { exact: true });
  const before = await x.inputValue();
  await hands.type('Place, X', HOP_AWAY);
  await hands.leaveField();
  await stands(hands, 'The map changed');
  await hands.key('b');
  await hands.shot('66-the-map-changed');
  await hands.key('Escape', 'ControlOrMeta+z');
  await stands(hands, 'Done by the bot');
  assert.equal(await x.inputValue(), before);
  // A name is not part of what is played.
  await hands.key('Escape');
  await hands.type('Title', 'Renamed');
  await page.locator('.ed-title', { hasText: 'Renamed' }).waitFor();
  await page.waitForTimeout(600);
  await stands(hands, 'Done by the bot');
  await hands.leaveField();
  await hands.pick('First hop, block');
  tour.done('a change makes the answer old, undo brings it back, and a name changes nothing');

  await hands.type('Place, X', HOP_AWAY);
  await hands.leaveField();
  await stands(hands, 'The map changed');
  await hands.key('b');
  await hands.button('Check again').click();
  await stands(hands, 'No way found');
  await hands.shot('67-not-shown-yet');
  await hands.button('Go to the place').click();
  await hands.shot('68-the-place');
  const { width, height } = SIZES.usual;
  for (const place of z.array(z.array(z.number())).parse(await page.evaluate('(({ from, to }) => [from, to])(window.editor.workspace.check.view.open.stuck[0])'))) {
    const { x: across, y: down } = await hands.spot(place);
    assert.ok(across > 264 && across < width - 280 && down > 44 && down < height - 44, `The place is at ${across}, ${down}.`);
  }
  await page.setViewportSize(SIZES.small);
  await hands.key('b');
  await hands.shot('69-not-shown-yet-small');
  await fits(hands);
  await hands.button('Go to the place').click();
  await hands.shot('70-the-place-small');
  await hands.key('b');
  await hands.button('Search longer, in another way').click();
  await stands(hands, 'Checking');
  // Going to another map ends it.
  await hands.button('Maps').click();
  await hands.button('Copy Renamed').click();
  await page.locator('.ed-title', { hasText: 'Renamed copy' }).waitFor();
  await stands(hands, 'No way found');
  await hands.close();
  tour.done('looked at the place where the bot got stuck, and a copy of the map has the same answer');
}

async function byAPlayer(tour: Tour): Promise<void> {
  const hands = await (await Hands.open(tour, `${tour.url}?edit=new-bhop&checker=none`, SIZES.small)).ready();
  const { page } = hands;
  await page.waitForTimeout(600);
  assert.equal(await page.locator('.ed-check-panel').isVisible(), false);
  await hands.key('b');
  await page.getByText('Nobody has finished this map here yet').waitFor();

  // From a stage it is not all of the map, so that is no proof.
  await hands.key('Escape', '2', 'f');
  await hands.button('Stage').click();
  await hands.drag(await hands.spot(STAGE.from), await hands.spot(STAGE.to));
  await hands.pick('Stage 2');
  await hands.button('Play from this stage').click();
  await finish(hands, STAGE.jump);
  await page.waitForTimeout(600);
  assert.equal(await page.locator('.ed-check-panel').isVisible(), false);
  await hands.key('ControlOrMeta+z', '1');
  assert.equal((await hands.map()).zones.length, 2);

  await hands.key('p');
  await finish(hands);
  await stands(hands, 'Done by a player');
  await hands.key('b');
  await hands.shot('71-done-by-a-player');
  await fits(hands);
  await hands.button('Watch the player').click();
  await page.getByText('WATCHING A PLAYER').waitFor();
  await hands.shot('72-watching-the-player');
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });

  // It is the run that goes into the measuring, also after the page was loaded again.
  await page.goto(`${tour.url}?edit=new-bhop&checker=pretend`);
  await hands.ready();
  await stands(hands, 'Done by a player');
  await hands.key('b');
  await hands.button('How hard is it?').click();
  await page.getByText('43 of 50 tries').waitFor({ timeout: CHECK_WAIT });
  await hands.shot('73-player-measured');
  assert.equal(await hands.button('Watch the bot').count(), 0);
  await hands.close();
  tour.done('finished it by hand, watched that, and measured along it');
}

export async function check(tour: Tour): Promise<void> {
  await forReal(tour);
  await stopped(tour);
  tour.done('stopped a check, closed the help from beside it, and gave the map a long title');
  await byTheBot(tour);
  if (tour.canPlay) await byAPlayer(tour);
}
