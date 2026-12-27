import { describe, expect, it } from 'vitest';
import type { Point } from '../geometry/geometry.types';
import { add } from '../geometry/vector';
import { mapWith } from '../testing/map-files';
import { cornerChoice } from './corner-choice';
import { addCorner, moveCorners, removeCorners, standingHull } from './hull-shape';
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
