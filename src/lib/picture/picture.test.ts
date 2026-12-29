import { describe, expect, it } from 'vitest';
import { dot, subtract } from '../geometry/vector';
import { layMap } from '../map-file/lay-map';
import { aimOf, boxesOf, lensOf } from '../overlook/overlook';
import { FIXTURE_TEXTS, mapWith, mustRead } from '../testing/map-files';
import { chooseView } from './choose-view';
import { layTitle } from './lay-title';
import { LETTERING, PICTURE } from './picture.config';

const ASPECT = PICTURE.width / (PICTURE.height - PICTURE.band);
const NOTHING = { x: 0, y: 0, z: 0 };

/** Every letter is half as wide as it is high. */
function measure(text: string, size: number): number {
  return text.length * size * 0.5;
}

function lay(title: string): ReturnType<typeof layTitle> {
  return layTitle(title, LETTERING.title, measure);
}

describe('chooseView', () => {
  it.each([...FIXTURE_TEXTS.keys()])('stands in the open and sees a good part of the map: %s', (id) => {
    const { room, view } = chooseView(layMap(mustRead(FIXTURE_TEXTS.get(id) ?? ''), id));
    const place = { x: view.x, y: view.y, z: view.z };
    const { ahead, right, up } = aimOf(view.yaw, view.pitch);
    const lens = lensOf(view.fov, ASPECT);
    expect(room.world.trace(place, place, NOTHING, NOTHING).startSolid).toBe(false);
    const boxes = boxesOf(room);
    const seen = boxes.filter(({ min, max }) => {
      const way = subtract([(min.x + max.x) / 2, max.y + 1, (min.z + max.z) / 2], [view.x, view.y, view.z]);
      const depth = dot(way, ahead);
      if (depth <= 0 || Math.abs(dot(way, right)) > lens.across * depth || Math.abs(dot(way, up)) > lens.high * depth) return false;
      return room.world.trace(place, { x: (min.x + max.x) / 2, y: max.y + 1, z: (min.z + max.z) / 2 }, NOTHING, NOTHING).fraction >= 1;
    });
    expect(seen.length).toBeGreaterThan(boxes.length * 0.15);
  });

  it('takes the view of a player when nobody can look in from outside', () => {
    const solid = mapWith({ parts: [
      { id: 'roof', type: 'block', min: [-600, 200, -600], max: [600, 900, 600] },
      { id: 'left', type: 'block', min: [-600, -16, -600], max: [-256, 200, 600] },
      { id: 'right', type: 'block', min: [256, -16, -600], max: [600, 200, 600] },
      { id: 'front', type: 'block', min: [-256, -16, -600], max: [256, 200, -256] },
      { id: 'back', type: 'block', min: [-256, -16, 256], max: [256, 200, 600] },
    ] });
    const { room, view } = chooseView(layMap(solid, 'closed'));
    const place = { x: view.x, y: view.y, z: view.z };
    expect(room.world.trace(place, place, NOTHING, NOTHING).startSolid).toBe(false);
  });
});

describe('layTitle', () => {
  it('writes a short one as large as it goes', () => {
    expect(lay('First hops')).toEqual({ size: LETTERING.title.sizes[0], lines: ['First hops'] });
  });

  it.each(['A long title that needs more than a single line to be read', 'W'.repeat(80), '跳'.repeat(80), `${'word '.repeat(40)}end`])('keeps %j inside', (title) => {
    const { size, lines } = lay(title);
    expect(lines.length).toBeLessThanOrEqual(LETTERING.title.lines);
    for (const line of lines) expect(measure(line, size)).toBeLessThanOrEqual(LETTERING.title.width);
  });

  it('shows where it cut something off', () => {
    expect(lay('W'.repeat(200)).lines.at(-1)).toMatch(/\.\.\.$/);
  });

  it('drops breaks and signs that turn text around', () => {
    expect(lay('one\n\u202Etwo\t three').lines).toEqual(['one two three']);
  });

  it('never cuts a letter of several signs in two', () => {
    const family = '👨‍👩‍👧';
    expect(lay(family.repeat(300)).lines.join('').replace('...', '').replaceAll(family, '')).toBe('');
  });
});
