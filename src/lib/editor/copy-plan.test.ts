import { describe, expect, it } from 'vitest';
import type { MapPart, MapZone } from '../map-file/map-file.types';
import { mapWith } from '../testing/map-files';
import { thingBounds } from './bounds';
import { thingsIn } from './commands';
import { copiesOf, copyDesk } from './copy-plan';
import { MOST_COPIES } from './copy-plan.config';
import { lineUp, spreadOut } from './line-up';
import { MapEditor } from './map-editor';
import { pickThings } from './things';

const BLOCK: MapPart = { id: 'hop', type: 'block', name: 'Hop', min: [0, 0, 0], max: [64, 16, 64] };
const STAGE: MapZone = { id: 'stage', type: 'stage', min: [0, 16, 0], max: [64, 112, 64], spawn: { at: [32, 16, 48], yaw: 0 } };
const PLAN = { count: 10, by: [0.1, 16, -128], turn: 0, isRound: false } as const;

describe('a row of copies', () => {
  it('adds its steps as they are written', () => {
    const { parts } = copiesOf({ parts: [BLOCK], zones: [], signs: [] }, PLAN);
    expect(parts).toHaveLength(10);
    expect(parts[9]).toMatchObject({ min: [1, 160, -1280], max: [65, 176, -1216] });
  });

  it('comes back to where it began after a full round', () => {
    const { parts } = copiesOf({ parts: [BLOCK], zones: [], signs: [] }, { count: 12, by: [0, 0, -256], turn: 30, isRound: true });
    const last = parts.at(-1);
    expect(last?.type === 'block' && last.min.every((value) => Math.abs(value) < 0.05)).toBe(true);
  });

  it('takes the spot along that a fall in a stage goes back to', () => {
    const { zones } = copiesOf({ parts: [], zones: [STAGE], signs: [] }, { count: 1, by: [0, 0, -512], turn: 90, isRound: false });
    expect(zones[0]).toMatchObject({ spawn: { at: [48, 16, -480], yaw: 90 } });
  });

  it('is one step, with ids of its own, and only what was shown', () => {
    const editor = new MapEditor(mapWith({ parts: [BLOCK] }));
    const before = editor.map;
    editor.select(['hop']);
    const desk = copyDesk(editor);
    expect(desk.open(2, -1)).toEqual({ ok: true });
    desk.set({ ...PLAN, turn: 15 });
    const boxes = desk.ghosts.map(thingBounds);
    expect(editor.map).toBe(before);
    expect(desk.apply()).toEqual({ ok: true });
    expect(editor.map.parts).toHaveLength(before.parts.length + 10);
    expect(editor.selected().map(thingBounds)).toEqual(boxes);
    expect(new Set(editor.map.parts.map(({ id }) => id)).size).toBe(editor.map.parts.length);
    expect(desk.plan).toBeNull();
    editor.undo();
    expect(editor.map).toBe(before);
  });

  it('says what is wrong with a plan and changes nothing', () => {
    const editor = new MapEditor(mapWith({ parts: [BLOCK] }));
    const before = editor.map;
    editor.select(['hop']);
    const desk = copyDesk(editor);
    for (const plan of [{ ...PLAN, count: 0 }, { ...PLAN, count: 1.5 }, { ...PLAN, count: MOST_COPIES + 1 }, { ...PLAN, by: [0, 0, 0] as const }]) {
      desk.set(plan);
      expect(desk.ghosts).toEqual([]);
      const result = desk.apply();
      expect(result.ok ? '' : result.message).not.toBe('');
      expect(desk.plan).toBe(plan);
    }
    expect(editor.map).toBe(before);
  });
});

describe('several things', () => {
  const map = mapWith({
    parts: [
      BLOCK,
      { id: 'b', type: 'block', min: [100, 0, 10], max: [132, 48, 42] },
      { id: 'c', type: 'block', min: [500, 8, -7], max: [628, 24, 57] },
    ],
  });
  const things = pickThings(map, new Set(['hop', 'b', 'c']));
  const boxesOf = (after: typeof map): ReturnType<typeof thingBounds>[] => pickThings(after, new Set(['hop', 'b', 'c'])).map(thingBounds);

  it('line up on the outermost side or on the middle of all', () => {
    expect(boxesOf(lineUp(map, things, 1, 'max')).map(({ max }) => max[1])).toEqual([48, 48, 48]);
    expect(boxesOf(lineUp(map, things, 2, 'min')).map(({ min }) => min[2])).toEqual([-7, -7, -7]);
    const middles = boxesOf(lineUp(map, things, 0, 'middle')).map(({ min, max }) => (min[0] + max[0]) / 2);
    expect(middles).toEqual([314, 314, 314]);
  });

  it('spread out with as much room between each two', () => {
    const [a, b, c] = boxesOf(spreadOut(map, things, 0));
    expect([a?.min[0], c?.max[0]]).toEqual([0, 628]);
    expect((b?.min[0] ?? 0) - (a?.max[0] ?? 0)).toBe((c?.min[0] ?? 0) - (b?.max[0] ?? 0));
  });

  it('stay where they are when there is nothing to do', () => {
    expect(spreadOut(map, things.slice(0, 2), 0)).toBe(map);
    expect(thingsIn({ parts: [], zones: [], signs: [] })).toEqual([]);
  });
});
