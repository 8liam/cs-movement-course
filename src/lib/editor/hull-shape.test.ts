import { describe, expect, it } from 'vitest';
import type { Point } from '../geometry/geometry.types';
import { add } from '../geometry/vector';
import { layMap } from '../map-file/lay-map';
import { layPart } from '../map-file/lay-part';
import { mapHash } from '../map-file/map-hash';
import { RISES } from '../map-file/map-file.config';
import type { MapPart, PartOf } from '../map-file/map-file.types';
import { mapWith } from '../testing/map-files';
import { cornerChoice } from './corner-choice';
import { addCorner, asHull, moveCorners, removeCorners, standingHull } from './hull-shape';
import type { HullPart } from './hull-shape';
import { MapEditor } from './map-editor';

const CUBE: HullPart = {
  id: 'cube',
  type: 'hull',
  points: [[0, 0, 0], [64, 0, 0], [64, 0, 64], [0, 0, 64], [0, 64, 0], [64, 64, 0], [64, 64, 64], [0, 64, 64]],
};

function expectPoints(found: readonly Point[], wanted: readonly Point[]): void {
  expect(found).toHaveLength(wanted.length);
  for (const [index, point] of wanted.entries()) for (const axis of [0, 1, 2] as const) expect(found[index]?.[axis]).toBeCloseTo(point[axis], 2);
}

it('knows the corners, edges and sides of a shape', () => {
  const { sides, edges } = standingHull(CUBE);
  expect(sides).toHaveLength(6);
  expect(sides.every(({ corners }) => corners.length === 4)).toBe(true);
  expect(edges).toHaveLength(12);
});

describe.each([undefined, 30, 90, -137])('a shape turned by %s', (yaw) => {
  const part: HullPart = yaw === undefined ? CUBE : { ...CUBE, yaw };
  const before = standingHull(part).corners;

  it('moves the corners that are held and none else', () => {
    const by: Point = [16, 24, -8];
    const held = new Set([5, 6]);
    expectPoints(standingHull(moveCorners(part, held, by)).corners, before.map((point, index) => (held.has(index) ? add(point, by) : point)));
  });

  it('gets a corner where it is put, and loses one without the others moving', () => {
    const at: Point = [40, 120, 24];
    const more = addCorner(part, at);
    expectPoints(standingHull(more).corners, [...before, at]);
    expectPoints(standingHull(removeCorners(more, new Set([8]))).corners, before);
  });
});

it('keeps whole numbers whole', () => {
  expect(moveCorners(CUBE, new Set([4]), [-16, 0.125, 0]).points[4]).toEqual([-16, 64.125, 0]);
});

function start(part: HullPart = CUBE): { readonly editor: MapEditor; readonly choice: ReturnType<typeof cornerChoice> } {
  const editor = new MapEditor(mapWith({ parts: [part] }));
  editor.select([part.id]);
  return { editor, choice: cornerChoice(editor) };
}

describe('corners that are chosen', () => {
  it('get a new one over them, on the grid and chosen, and undo takes it back', () => {
    const { editor, choice } = start();
    expect(choice.add()).toEqual({ ok: true });
    expect(choice.part?.points[8]).toEqual([32, 80, 32]);
    expect(choice.only).toBe(8);
    editor.undo();
    expect(choice.part).toEqual(CUBE);
    expect(choice.corners.size).toBe(0);
  });

  it('can not go when too little would be left, and it says so', () => {
    const { choice } = start({ id: 'tent', type: 'hull', points: [[0, 0, 0], [64, 0, 0], [0, 0, 64], [0, 64, 0]] });
    choice.choose([3]);
    const result = choice.remove();
    expect(result.ok ? '' : result.message).toContain('at least 4 corners');
    expect(choice.part?.points).toHaveLength(4);
  });

  it('never leave a flat shape behind', () => {
    const { editor, choice } = start({ id: 'tent', type: 'hull', points: [[0, 0, 0], [64, 0, 0], [0, 0, 64], [64, 0, 64], [32, 64, 32]] });
    const { map } = editor;
    choice.choose([4]);
    const result = choice.remove();
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.message).not.toBe('');
    expect(editor.map).toBe(map);
  });

  it('are forgotten when another shape is selected', () => {
    const { editor, choice } = start();
    choice.choose([1, 2]);
    expect(choice.only).toBeNull();
    editor.select(['floor']);
    expect(choice.part).toBeNull();
    expect(choice.corners.size).toBe(0);
  });
});

function planesOf(part: MapPart): readonly (readonly number[])[] {
  // Which zero it is makes no difference to a player.
  return layPart(part).solids.flatMap(({ brush: { planes } }) => planes.map(({ normal: { x, y, z }, dist }) => [x + 0, y + 0, z + 0, dist + 0]));
}

function hashWith(part: MapPart): string {
  return mapHash(layMap(mapWith({ parts: [part] })));
}

function sorted(planes: readonly (readonly number[])[]): readonly string[] {
  return planes.map((plane) => plane.join(' ')).toSorted();
}

function shapeOf(part: MapPart): HullPart {
  const shape = asHull(part);
  if (shape === null) throw new Error('It has no shape.');
  return shape;
}

const PLACES = [
  { min: [0, 0, 0], max: [128, 64, 256] },
  { min: [-37.5, 12.25, 100.1], max: [90.3, 77.7, 413.9] },
] as const;
const WEDGES = PLACES.flatMap((box) => RISES.flatMap((rise) => [{}, { low: 16 }].map((low): PartOf<'wedge'> => ({ id: 'one', type: 'wedge', ...box, rise, ...low }))));

describe('a block or a wedge as a free shape', () => {
  it('is the same solid to the last bit for a block, with its planes in the same order', () => {
    for (const box of PLACES) {
      for (const yaw of [undefined, 15, 33.3, 45, 90, -137]) {
        const block: PartOf<'block'> = { id: 'one', type: 'block', ...box, ...(yaw === undefined ? {} : { yaw }) };
        expect(planesOf(shapeOf(block))).toEqual(planesOf(block));
      }
    }
  });

  it('keeps the hash of a map for a block, so its runs still count', () => {
    const block: PartOf<'block'> = { id: 'one', type: 'block', ...PLACES[1], yaw: 33.3 };
    expect(hashWith(shapeOf(block))).toBe(hashWith(block));
    const [wedge] = WEDGES;
    if (wedge !== undefined) expect(hashWith(shapeOf(wedge))).not.toBe(hashWith(wedge));
  });

  it('has the same planes to the last bit for a wedge that is not turned or turned by quarters', () => {
    for (const wedge of WEDGES) {
      for (const part of [wedge, { ...wedge, yaw: 90 }, { ...wedge, yaw: 180 }, { ...wedge, yaw: -90 }]) {
        expect(sorted(planesOf(shapeOf(part)))).toEqual(sorted(planesOf(part)));
      }
    }
  });

  // The format sorts the corners of a free shape and not those of a wedge, so the sums round in another order.
  it('has the same planes but for rounding for a wedge that is turned by anything else', () => {
    for (const wedge of WEDGES) {
      for (const yaw of [15, 33.3, 45, -137]) {
        const part = { ...wedge, yaw };
        const planes = planesOf(part);
        const others = planesOf(shapeOf(part));
        expect(others).toHaveLength(planes.length);
        for (const plane of planes) expect(others.some((other) => other.every((value, index) => Math.abs(value - (plane[index] ?? NaN)) < 1e-11))).toBe(true);
      }
    }
  });

  it('keeps what else there is to a part, and is there only for simple solids', () => {
    const { min, max } = PLACES[0];
    expect(asHull({ id: 'one', name: 'First', type: 'block', min, max, yaw: 30, surface: 'glass' })).toMatchObject({ id: 'one', name: 'First', type: 'hull', yaw: 30, surface: 'glass' });
    expect(asHull(CUBE)).toBe(CUBE);
    expect(asHull({ id: 'one', type: 'stairs', min, max, rise: 'north', steps: 4 })).toBeNull();
  });
});

describe('a block while corners are edited', () => {
  const block: PartOf<'block'> = { id: 'cube', type: 'block', min: [0, 0, 0], max: [64, 64, 64] };

  it('has corners only then, and stays a block until one of them goes', () => {
    const editor = new MapEditor(mapWith({ parts: [block] }));
    const { map } = editor;
    editor.select(['cube']);
    const choice = cornerChoice(editor);
    expect(choice.part).toBeNull();
    choice.edit(true);
    expect(choice.part?.points).toHaveLength(8);
    expect(editor.map).toBe(map);
    choice.choose([0]);
    expect(choice.remove()).toEqual({ ok: true });
    expect(editor.map.parts.find(({ id }) => id === 'cube')?.type).toBe('hull');
    expect(choice.part?.points).toHaveLength(7);
    editor.undo();
    expect(editor.map).toEqual(map);
    choice.edit(false);
    expect(choice.part).toBeNull();
  });

  it('gets a new corner at once', () => {
    const editor = new MapEditor(mapWith({ parts: [block] }));
    editor.select(['cube']);
    expect(cornerChoice(editor).add()).toEqual({ ok: true });
    expect(cornerChoice(editor).part?.points[8]).toEqual([32, 80, 32]);
  });
});
