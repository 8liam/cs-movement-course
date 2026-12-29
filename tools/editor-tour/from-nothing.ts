/**
 * What someone does who has no map yet: makes one in the editor, draws what is missing, plays it to the
 * finish and finds it saved. Once for each mode, with the mouse and the keyboard only.
 */
import assert from 'node:assert/strict';
import { z } from 'zod';
import { PLAY_TIMEOUT, SIZES, SMALL_BHOP, SMALL_KZ, SMALL_SURF } from './editor-tour.config.ts';
import { Hands, part } from './hands.ts';
import type { SeenMap, Tour } from './hands.ts';

type Spot = readonly [number, number, number];

const PLAYING = 'window.editor.workspace.playing.sandbox';

/** From a map that is there to a new one, by the button at the top. */
async function newMap(tour: Tour, mode: string, title: string): Promise<Hands> {
  const hands = await (await Hands.open(tour, `${tour.url}?edit=new-bhop`, SIZES.usual)).ready();
  const { page } = hands;
  await hands.button('Maps').click();
  await hands.button('New map').click();
  await page.getByLabel('Name', { exact: true }).fill(title);
  await page.getByLabel(mode).check();
  await hands.button('Make the map').click();
  await page.locator('.ed-title', { hasText: title }).waitFor();
  return hands;
}

async function drawBox(hands: Hands, tool: string, from: Spot, to: Spot): Promise<void> {
  await hands.button(tool).click();
  const [start, end] = [await hands.spot(from), await hands.spot(to)];
  await hands.drag(start, end);
}

async function clickAt(hands: Hands, at: Spot): Promise<void> {
  const { x, y } = await hands.spot(at);
  await hands.page.mouse.move(x, y);
  await hands.page.mouse.down();
  await hands.page.mouse.up();
}

async function write(hands: Hands, text: string): Promise<void> {
  const box = hands.page.getByLabel('Text of the sign');
  await box.waitFor();
  await hands.page.waitForFunction('document.activeElement?.tagName === "TEXTAREA"');
  await hands.page.keyboard.type(text);
  await hands.page.keyboard.press('Enter');
  await box.waitFor({ state: 'hidden' });
}

/** Selects a finish with the floor under it. */
async function pickFinish(hands: Hands): Promise<void> {
  await hands.pick('finish, finish zone');
  await hands.page.getByRole('option', { name: 'Finish, block' }).click({ modifiers: ['ControlOrMeta'] });
}

async function startPlaying(hands: Hands, press: () => Promise<void>): Promise<void> {
  await press();
  await hands.page.locator('.hud').waitFor();
  await hands.page.waitForFunction('document.pointerLockElement !== null');
}

async function stopPlaying(hands: Hands): Promise<void> {
  await hands.key('p');
  await hands.page.locator('.hud').waitFor({ state: 'detached' });
}

async function until(hands: Hands, what: string): Promise<void> {
  await hands.page.waitForFunction(what, undefined, { timeout: PLAY_TIMEOUT, polling: 'raf' });
}

/** The file has what is on the screen, and it opens again. */
async function expectSaved(hands: Hands, id: string): Promise<SeenMap> {
  await hands.page.locator('.ed-save[data-state="saved"]').waitFor();
  const map = await hands.map();
  const stored = z.string().parse(await hands.page.evaluate(`window.store.textOf('${id}')`));
  assert.deepEqual(JSON.parse(stored).parts.length, map.parts.length);
  await hands.page.reload();
  await hands.ready();
  assert.deepEqual(await hands.map(), map);
  return map;
}

async function bhop(tour: Tour): Promise<void> {
  const { title, id, blocks, finishBy, stage, sign, signAt } = SMALL_BHOP;
  const hands = await newMap(tour, 'Bhop', title);
  const { page } = hands;
  const steps = page.getByRole('region', { name: 'First steps' });
  await steps.waitFor();
  await hands.shot('20-new-map');
  await pickFinish(hands);
  await hands.type('Move this far, Z', String(finishBy));
  await hands.leaveField();
  for (const [x, y, z_] of blocks) {
    await hands.button('Block').click();
    await hands.type('Place, X', String(x));
    await hands.type('Place, Y', String(y));
    await hands.type('Place, Z', String(z_));
    await hands.leaveField();
  }
  assert.equal(await steps.locator('.is-done').count(), 2);

  // A box over one of them, a bit smaller than the block. It fits the block all the same.
  await hands.key('2', 'Escape', 'f');
  await drawBox(hands, 'Stage', stage.from, stage.to);
  const [x, y, z_] = blocks[0];
  const drawn = (await hands.map()).zones.find(({ type }) => type === 'stage');
  assert.deepEqual(drawn?.min, [x, y + 16, z_]);
  await hands.shot('21-stage-drawn');
  await hands.key('1');

  await hands.key('t');
  await hands.pick('Spawn');
  await hands.key('f');
  await clickAt(hands, signAt);
  await write(hands, sign);
  assert.deepEqual((await hands.map()).signs.map(({ text }) => text), [sign]);
  await hands.shot('22-text');

  if (tour.canPlay) {
    await hands.pick('Stage 2');
    await startPlaying(hands, () => hands.button('Play from this stage').click());
    await until(hands, `${PLAYING}.player.onGround`);
    const at = await hands.player();
    assert.ok(at.z > z_ && at.z < z_ + 128 && at.phase === 'running', JSON.stringify(at));
    await hands.shot('23-from-the-stage');
    // Off the side. The fall goes back to the stage.
    await page.keyboard.down('a');
    await until(hands, `${PLAYING}.player.currPos.y < -40`);
    await page.keyboard.up('a');
    await until(hands, `${PLAYING}.player.onGround`);
    const back = await hands.player();
    assert.ok(back.z > z_ && back.z < z_ + 128, JSON.stringify(back));
    await stopPlaying(hands);

    await startPlaying(hands, () => hands.button('Play').click());
    await page.keyboard.down('w');
    await until(hands, `${PLAYING}.player.currPos.z < -100`);
    await page.keyboard.down('Space');
    await until(hands, `${PLAYING}.run.phase === "finished"`);
    await page.keyboard.up('Space');
    await page.keyboard.up('w');
    await hands.shot('24-bhop-finished');
    await stopPlaying(hands);
    await steps.getByText('That is all it takes').waitFor();
    await hands.shot('25-first-steps-done');
  }
  const map = await expectSaved(hands, id);
  assert.equal(map.parts.length, 5);
  await hands.close();
  tour.done(`bhop from nothing: ${tour.canPlay ? 'built, played and saved' : 'built and saved'}`);
}

async function surf(tour: Tour): Promise<void> {
  const { title, id, length, finishAt, slideAt, reset } = SMALL_SURF;
  const hands = await newMap(tour, 'Surf', title);
  const { page } = hands;
  await hands.pick('First ramp, ramp');
  await hands.type('Length', String(length));
  await hands.leaveField();
  // Without a finish there is a warning, and its button draws one.
  await hands.pick('finish, finish zone');
  await hands.key('Delete');
  await hands.button('1 warning').click();
  await hands.shot('30-warning');
  await hands.key('Escape', '2', 'Escape', 'f');
  await hands.button('1 warning').click();
  await hands.button('Draw a finish').click();
  await clickAt(hands, finishAt);
  // The box of the warnings goes away with the last of them.
  await page.getByText('No warnings').waitFor();
  await drawBox(hands, 'Reset', reset.from, reset.to);
  assert.deepEqual((await hands.map()).zones.map(({ type }) => type), ['start', 'finish', 'reset']);
  await hands.key('1', 'Escape', 'f');
  await hands.shot('31-surf');

  if (tour.canPlay) {
    await startPlaying(hands, () => hands.key('p'));
    await page.keyboard.down('w');
    await until(hands, `${PLAYING}.player.currPos.z < ${slideAt}`);
    await page.keyboard.up('w');
    await page.keyboard.down('a');
    await until(hands, `${PLAYING}.player.currPos.z < -700`);
    await hands.shot('32-surfing');
    await until(hands, `${PLAYING}.run.phase === "finished"`);
    await page.keyboard.up('a');
    await hands.shot('33-surf-finished');
    await stopPlaying(hands);
  }
  await expectSaved(hands, id);
  await hands.close();
  tour.done(`surf from nothing: ${tour.canPlay ? 'built, played and saved' : 'built and saved'}`);
}

async function kz(tour: Tour): Promise<void> {
  const { title, id, block, finishBy, signAt, sign, jumps } = SMALL_KZ;
  const hands = await newMap(tour, 'KZ', title);
  const { page } = hands;
  await pickFinish(hands);
  await hands.type('Move this far, Y', String(finishBy.y));
  await hands.type('Move this far, Z', String(finishBy.z));
  await hands.leaveField();
  await hands.button('Block').click();
  for (const [index, axis] of ['X', 'Y', 'Z'].entries()) await hands.type(`Place, ${axis}`, String(block[index]));
  await hands.leaveField();
  await hands.key('3');
  await hands.pick('First jump, block');
  await hands.key('f');
  await hands.button('Wall text').click();
  await clickAt(hands, signAt);
  await write(hands, sign);
  await hands.shot('40-kz-front');
  await hands.key('1', 'Escape', 'f');
  assert.equal(part(await hands.map(), 'block-1').min?.[1], block[1]);
  await hands.shot('41-kz');

  if (tour.canPlay) {
    await startPlaying(hands, () => hands.key('p'));
    await page.keyboard.down('w');
    for (const { at, to } of jumps) {
      await until(hands, `${PLAYING}.player.onGround && ${PLAYING}.player.currPos.z < ${at}`);
      await page.keyboard.down('Space');
      await until(hands, `!${PLAYING}.player.onGround`);
      await page.keyboard.up('Space');
      await until(hands, `${PLAYING}.player.onGround && ${PLAYING}.player.currPos.y >= ${to}`);
    }
    await page.keyboard.up('w');
    await until(hands, `${PLAYING}.run.phase === "finished"`);
    await hands.shot('42-kz-finished');
    await stopPlaying(hands);
  }
  await expectSaved(hands, id);
  await hands.close();
  tour.done(`kz from nothing: ${tour.canPlay ? 'built, played and saved' : 'built and saved'}`);
}

/** Copies, renames and deletes a map, and goes from one to the other. */
async function shelf(tour: Tour): Promise<void> {
  const hands = await newMap(tour, 'Bhop', 'Shelf');
  const { page } = hands;
  const title = (text: string): Promise<void> => page.locator('.ed-title').getByText(text, { exact: true }).waitFor();
  await hands.button('Maps').click();
  await hands.button('Copy Shelf').click();
  await title('Shelf copy');
  await hands.button('Maps').click();
  await hands.button('Rename Shelf copy').click();
  await page.getByLabel('New name').fill('Second shelf');
  await page.keyboard.press('Enter');
  await title('Second shelf');
  assert.equal(new URL(page.url()).hash, '#second-shelf');
  await hands.button('Maps').click();
  await hands.button('Delete Second shelf').waitFor();
  await hands.shot('50-maps');
  await hands.button('Delete Second shelf').click();
  await page.getByRole('dialog').getByText('maps/.trash').waitFor();
  await hands.shot('51-delete');
  await hands.button('Delete it').click();
  await title('New map');
  await hands.button('Maps').click();
  await page.getByRole('button', { name: /^Shelf/ }).click();
  await title('Shelf');
  assert.equal(await page.evaluate('window.store.textOf("second-shelf") === undefined'), true);
  await hands.close();
  tour.done('copied, renamed, deleted and changed between maps');
}

export async function fromNothing(tour: Tour): Promise<void> {
  await bhop(tour);
  await surf(tour);
  await kz(tour);
  await shelf(tour);
}
