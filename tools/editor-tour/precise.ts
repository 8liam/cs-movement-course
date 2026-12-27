/** Builds what has to be exact with mouse and keyboard: ramps that go on from each other, a row, a free shape and a hole. */
import assert from 'node:assert/strict';
import { z } from 'zod';
import { PLAY_TIMEOUT, SIZES } from './editor-tour.config.ts';
import { Hands } from './hands.ts';
import type { Tour } from './hands.ts';
import { BEND_PULL, ROW, ROW_FINISH_BY, ROW_JUMP_AT, SURF } from './precise.config.ts';

const point = z.tuple([z.number(), z.number(), z.number()]);
const rampSchema = z.object({ type: z.literal('ramp'), id: z.string(), at: point, yaw: z.number(), turn: z.number().optional(), length: z.number(), fall: z.number(), width: z.number(), steepness: z.number() });
const boxSchema = z.object({ type: z.literal('block'), id: z.string(), min: point, max: point });
const shapeSchema = z.object({ type: z.literal('hull'), points: z.array(point) });
const windowSchema = z.object({ type: z.literal('window'), hole: z.object({ min: z.tuple([z.number(), z.number()]), max: z.tuple([z.number(), z.number()]) }) });

function read(hands: Hands, what: string): Promise<unknown> {
  return hands.page.evaluate(`window.editor.workspace.${what}`);
}

async function selected<Schema extends z.ZodType>(hands: Hands, schema: Schema): Promise<z.infer<Schema>> {
  return schema.parse(await read(hands, 'editor.selected()[0].item'));
}

async function ramps(tour: Tour): Promise<void> {
  const { url, done, canPlay } = tour;
  const hands = await (await Hands.open(tour, `${url}?edit=new-surf`, SIZES.usual)).ready();
  const { page } = hands;
  await hands.pick('First ramp');
  await page.mouse.move(700, 300);
  await hands.key('f', '2');
  await hands.pullHandle('ramp-turn', BEND_PULL.dx, BEND_PULL.dy, '40-bend');
  const first = await selected(hands, rampSchema);
  assert.ok((first.turn ?? 0) > 0 && (first.turn ?? 0) % 5 === 0, `It bends ${first.turn ?? 0} degrees.`);
  // Where the next one has to begin, asked of the picture of the first.
  await hands.key('Shift+N', 'Shift+N', 'f');
  await hands.shot('41-chain-from-above');
  const chain = z.array(z.unknown()).parse(await read(hands, 'editor.map.parts')).flatMap((part) => rampSchema.safeParse(part).data ?? []);
  assert.equal(chain.length, 3);
  for (const [index, ramp] of chain.entries()) {
    assert.equal(ramp.turn, first.turn);
    assert.equal(ramp.yaw, first.yaw + (first.turn ?? 0) * index);
  }
  // A straight one on the end, and back.
  await hands.key('n');
  assert.equal((await selected(hands, rampSchema)).turn, undefined);
  await hands.key('ControlOrMeta+z');
  done('bent a ramp with the mouse and chained two more to it');

  await hands.key('1', 'f');
  await hands.shot('42-chain');
  if (!canPlay) {
    await hands.close();
    return;
  }
  await page.mouse.move(SURF.mouse.from, SURF.mouse.y);
  await hands.key('p');
  await page.locator('.hud').waitFor();
  await page.waitForFunction('document.pointerLockElement !== null');
  await page.keyboard.down('w');
  await page.waitForFunction(`window.editor.workspace.playing.sandbox.player.currPos.z < ${SURF.letGoAt}`, undefined, { timeout: PLAY_TIMEOUT, polling: 'raf' });
  await page.keyboard.up('w');
  // The ridden side is on the right, so left holds on to it.
  await page.keyboard.down('a');
  const [start, second] = chain;
  assert.ok(start && second);
  const radians = (second.yaw * Math.PI) / 180;
  const way = [-Math.sin(radians), 0, -Math.cos(radians)] as const;
  const mouse: { x: number; y: number } = { x: SURF.mouse.from, y: SURF.mouse.y };
  let past = -Infinity;
  while (past < SURF.past) {
    const { x, y, z: ahead, onGround } = await hands.player();
    past = (x - second.at[0]) * way[0] + (ahead - second.at[2]) * way[2];
    // Under the foot of the ramp is where a player gets who fell through the joint or slid off.
    const ridge: number = second.at[1] - Math.max(0, past) * second.fall;
    assert.ok(!onGround && (past < 0 || (y < ridge + SURF.over && y > ridge - second.width * second.steepness)), `Fell off at ${past.toFixed(0)} along the second ramp.`);
    const wanted = Math.min(1, Math.hypot(x - start.at[0], ahead - start.at[2]) / start.length) * second.yaw + (Math.max(0, past) / second.length) * (second.turn ?? 0);
    const yaw = z.number().parse(await read(hands, 'playing.sandbox.player.yaw'));
    mouse.x = Math.max(SURF.mouse.to, mouse.x - (wanted - yaw) * SURF.pixels);
    await page.mouse.move(mouse.x, mouse.y);
    await page.waitForTimeout(SURF.look);
  }
  await hands.shot('43-surfing');
  await page.keyboard.up('a');
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });
  await hands.close();
  done('surfed over the joint onto the second ramp of the chain');
}

async function row(tour: Tour): Promise<void> {
  const { url, done, canPlay } = tour;
  const hands = await (await Hands.open(tour, `${url}?edit=new-bhop`, SIZES.usual)).ready();
  const { page } = hands;
  await hands.pick('finish, finish zone');
  await page.getByRole('option', { name: 'Finish, block' }).click({ modifiers: ['ControlOrMeta'] });
  await hands.type('Move by, Z', String(ROW_FINISH_BY));
  await hands.leaveField();
  await hands.pick('First hop, block');
  await page.mouse.move(700, 300);
  await hands.key('f', 'k');
  await hands.pullHandle('copy-step', 40, -50, '44-row-pulled');
  await hands.type('Copies', String(ROW.copies));
  await hands.type('Step, X', '0');
  await hands.type('Step, Y', '0');
  await hands.type('Step, Z', String(ROW.step));
  await hands.shot('45-row-typed');
  const before = (await hands.map()).parts.length;
  await hands.button(`Add ${ROW.copies} copies`).click();
  await hands.leaveField();
  const blocks = z.array(z.unknown()).parse(await read(hands, 'editor.map.parts')).flatMap((part) => boxSchema.safeParse(part).data ?? []).filter(({ id }) => id.startsWith('hop'));
  assert.equal((await hands.map()).parts.length, before + ROW.copies);
  assert.deepEqual(blocks.map(({ min }) => min[2]), Array.from({ length: ROW.copies + 1 }, (_, index) => -376 + index * ROW.step));
  done('repeated a block in a row, by hand and by numbers');

  // From one block straight across the gap to the next.
  await hands.pick('hop-2');
  await page.mouse.move(700, 300);
  await hands.key('f', '2', '-', '-', 'g');
  const [near, far] = blocks;
  assert.ok(near && far);
  const from = await hands.spot([near.min[0], near.max[1], near.min[2]]);
  const to = await hands.spot([far.min[0], far.max[1], far.max[2]]);
  await hands.drag({ x: from.x + 3, y: from.y - 2 }, { x: to.x - 2, y: to.y + 3 });
  await page.mouse.move(from.x + 200, from.y + 60);
  assert.equal(await page.locator('.ed-hint').textContent().then((text) => text?.includes(`Z ${ROW.step + 128}`)), true);
  await hands.shot('46-gap-measured');
  await hands.key('g');
  done('measured a gap');

  if (!canPlay) {
    await hands.close();
    return;
  }
  await hands.key('1', 'p');
  await page.locator('.hud').waitFor();
  await page.waitForFunction('document.pointerLockElement !== null');
  const isPast = (ahead: number): Promise<unknown> =>
    page.waitForFunction(`window.editor.workspace.playing.sandbox.player.currPos.z < ${ahead}`, undefined, { timeout: PLAY_TIMEOUT, polling: 'raf' });
  await page.keyboard.down('w');
  await isPast(ROW_JUMP_AT);
  await page.keyboard.down('Space');
  await page.waitForFunction('window.editor.workspace.playing.sandbox.run.phase === "finished"', undefined, { timeout: PLAY_TIMEOUT });
  await page.keyboard.up('Space');
  await page.keyboard.up('w');
  await hands.key('p');
  await page.locator('.hud').waitFor({ state: 'detached' });
  await hands.close();
  done('played over the row to the finish');
}

async function shapes(tour: Tour): Promise<void> {
  const { url, done } = tour;
  const hands = await (await Hands.open(tour, `${url}?edit=new-kz`, SIZES.usual)).ready();
  const { page } = hands;
  const before = (await hands.map()).parts.length;
  const tile = await hands.button('Stairs').boundingBox();
  assert.ok(tile);
  const start = { x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(700, 560, { steps: 8 });
  await hands.shot('47-out-of-the-palette');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal((await hands.map()).parts.length, before);
  await hands.drag(start, { x: 700, y: 560 });
  assert.equal((await hands.map()).parts.length, before + 1);
  await hands.key('Delete');
  done('saw a part on its way out of the palette, and called it off');

  await hands.button('Free shape').click();
  await page.mouse.move(700, 300);
  await hands.key('f', 'c');
  const shape = await selected(hands, shapeSchema);
  const corner = shape.points[4];
  assert.ok(corner);
  const at = await hands.spot(corner);
  await hands.drag(at, { x: at.x - 50, y: at.y - 40 });
  const pulled = await selected(hands, shapeSchema);
  assert.notDeepEqual(pulled.points[4], corner);
  assert.deepEqual(pulled.points.toSpliced(4, 1), shape.points.toSpliced(4, 1));
  await hands.type('Corner 5 at, Y', '77.5');
  assert.equal((await selected(hands, shapeSchema)).points[4]?.[1], 77.5);
  await hands.leaveField();
  await hands.shot('48-corner');
  await page.mouse.move(700, 700);
  await hands.key('v');
  assert.equal((await selected(hands, shapeSchema)).points.length, 9);
  await hands.key('Delete');
  assert.equal((await selected(hands, shapeSchema)).points.length, 8);
  await hands.key('Escape', 'Escape');
  done('pulled, typed, added and deleted a corner');

  await hands.button('Window').click();
  await page.mouse.move(700, 300);
  await hands.key('f');
  const wall = await selected(hands, windowSchema);
  await hands.pullHandle('hole-1,1', 60, -40, '49-hole');
  const { hole } = await selected(hands, windowSchema);
  assert.deepEqual(hole.min, wall.hole.min);
  assert.notDeepEqual(hole.max, wall.hole.max);
  await hands.close();
  done('pulled the hole of a window');
}

export async function precise(tour: Tour): Promise<void> {
  await ramps(tour);
  await row(tour);
  await shapes(tour);
}
