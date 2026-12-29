/** Puts in a platform and a booster, changes where they go with the mouse, looks at them move, and plays a map with both. */
import assert from 'node:assert/strict';
import { z } from 'zod';
import { PLAY_TIMEOUT, SIZES } from './editor-tour.config.ts';
import { Hands } from './hands.ts';
import type { Tour } from './hands.ts';
import { AIM_PULL, END_PULL, LIFTS, WATCHED } from './movers.config.ts';

const point = z.tuple([z.number(), z.number(), z.number()]);
const platformSchema = z.object({ type: z.literal('platform'), min: point, travel: point });
const boosterSchema = z.object({ type: z.literal('booster'), pitch: z.number().optional() });

async function selected<Schema extends z.ZodType>({ page }: Hands, schema: Schema): Promise<z.infer<Schema>> {
  return schema.parse(await page.evaluate('window.editor.workspace.editor.selected()[0].item'));
}

async function build(tour: Tour): Promise<void> {
  const hands = await (await Hands.open(tour, `${tour.url}?edit=new-bhop`, SIZES.usual)).ready();
  const { page } = hands;
  await hands.button('Platform').click();
  await page.mouse.move(700, 300);
  await hands.key('f');
  const { travel } = await selected(hands, platformSchema);
  await hands.pullHandle('platform-end', END_PULL.dx, END_PULL.dy, '90-end-of-a-platform');
  assert.notDeepEqual((await selected(hands, platformSchema)).travel, travel);
  await hands.key('ControlOrMeta+z');
  assert.deepEqual((await selected(hands, platformSchema)).travel, travel);
  const panel = hands.page.getByRole('region', { name: 'Moving platforms' });
  await hands.key('o');
  await panel.getByRole('button', { name: 'Stop' }).waitFor();
  await page.waitForTimeout(WATCHED);
  await hands.shot('91-platform-on-its-way');
  await panel.getByRole('button', { name: 'Back to the start' }).click();
  await panel.getByRole('button', { name: 'Play' }).waitFor();
  tour.done('pulled the end of the way of a platform, and saw it go there');

  await hands.button('Booster').click();
  await page.mouse.move(700, 300);
  await hands.key('f');
  const { pitch } = await selected(hands, boosterSchema);
  await hands.pullHandle('booster-aim', AIM_PULL.dx, AIM_PULL.dy, '92-aim-of-a-booster');
  assert.notEqual((await selected(hands, boosterSchema)).pitch, pitch);
  await hands.close();
  tour.done('turned the push of a booster up');
}

async function play(tour: Tour): Promise<void> {
  const hands = await (await Hands.open(tour, `${tour.url}?edit=${LIFTS.map}`, SIZES.usual)).ready();
  const { page } = hands;
  await hands.shot('93-boosters-and-platforms');
  await page.mouse.move(700, 300);
  await hands.key('p');
  await page.locator('.hud').waitFor();
  await page.waitForFunction('document.pointerLockElement !== null');
  await hands.shot('94-in-front-of-a-booster');
  const until = (what: string): Promise<unknown> => page.waitForFunction(`(({ currPos, onGround }) => ${what})(window.editor.workspace.playing.sandbox.player)`, undefined, { timeout: PLAY_TIMEOUT, polling: 'raf' });
  await page.keyboard.down('w');
  await until(`currPos.y > ${LIFTS.inTheAir}`);
  await page.keyboard.up('w');
  await until(`onGround && currPos.y >= ${LIFTS.ledge}`);
  await hands.shot('95-up-on-the-ledge');
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });
  await hands.close();
  tour.done('a booster threw the player up to a ledge');
}

export async function movers(tour: Tour): Promise<void> {
  await build(tour);
  if (tour.canPlay) await play(tour);
}
