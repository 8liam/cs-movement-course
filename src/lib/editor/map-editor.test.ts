import { describe, expect, it } from 'vitest';
import { emptyMap } from '../map-file/empty-map';
import { readMap } from '../map-file/read-map';
import { writeMap } from '../map-file/write-map';
import { EVERY_PART, EVERY_ZONE } from '../testing/every-part';
import { FIXTURE_TEXTS, mapWith, mustRead } from '../testing/map-files';
import { readClipboard, writeClipboard } from './clipboard';
import { addItems, changeSettings, copyItems, duplicateItems, removeItems, reorderItem, replaceThing } from './commands';
import type { Items } from './commands';
import { EDITOR_TEXT, HISTORY_LIMIT } from './editor.config';
import { MapEditor } from './map-editor';
import { moveThing } from './move-thing';
import { NEW_KINDS } from './new-items.config';
import { newItem } from './new-items';
import type { Landing } from './new-items';
import { hitsAlong } from './pick';
import { sizeThing } from './size-thing';
import { pickThings, spawnKey, thingsOf, withThings } from './things';

const BLOCK = { id: 'block-6', type: 'block', min: [0, 0, 0], max: [64, 16, 64] } as const;
const NOTHING: Items = { parts: [], zones: [], signs: [] };

function editorWith(...parts: Parameters<typeof mapWith>): MapEditor {
  return new MapEditor(mapWith(...parts));
}

function move(editor: MapEditor, by: readonly [number, number, number]): void {
  editor.change('Move', (map) => ({ map: withThings(map, pickThings(map, editor.selection).map((thing) => moveThing(thing, by))) }));
}

describe('undo', () => {
  it('goes back and forth through every step, with what was selected', () => {
    const editor = editorWith({ parts: [BLOCK] });
    const texts = [writeMap(editor.map)];
    editor.select(['block-6']);
    move(editor, [16, 0, 0]);
    texts.push(writeMap(editor.map));
    editor.change('Delete', (map) => removeItems(map, editor.selection));
    texts.push(writeMap(editor.map));
    expect([editor.undoLabel, editor.redoLabel]).toEqual(['Delete', null]);
    editor.undo();
    expect(writeMap(editor.map)).toBe(texts[1]);
    expect([...editor.selection]).toEqual(['block-6']);
    expect([editor.undoLabel, editor.redoLabel]).toEqual(['Move', 'Delete']);
    editor.undo();
    expect(writeMap(editor.map)).toBe(texts[0]);
    expect(editor.undoLabel).toBeNull();
    editor.undo();
    editor.redo();
    editor.redo();
    editor.redo();
    expect(writeMap(editor.map)).toBe(texts[2]);
    editor.undo();
    move(editor, [1, 0, 0]);
    expect(editor.redoLabel).toBeNull();
  });

  it('takes a drag back as one step', () => {
    const editor = editorWith({ parts: [BLOCK] });
    editor.select(['block-6']);
    const before = editor.map;
    const drag = editor.startDrag('Move');
    for (let x = 1; x <= 100; x++) {
      drag.update((start) => withThings(start, pickThings(start, editor.selection).map((thing) => moveThing(thing, [x, 0, 0]))));
    }
    drag.end();
    expect(thingsOf(editor.map).get('block-6')?.item).toMatchObject({ min: [100, 0, 0] });
    editor.undo();
    expect(editor.map).toBe(before);
    editor.redo();
    expect(thingsOf(editor.map).get('block-6')?.item).toMatchObject({ min: [100, 0, 0] });
  });

  it('leaves no step behind a drag that was given up or went nowhere', () => {
    const editor = editorWith({ parts: [BLOCK] });
    const before = editor.map;
    const drag = editor.startDrag('Move');
    drag.update((start) => removeItems(start, new Set(['block-6'])).map);
    expect(editor.map).not.toBe(before);
    drag.cancel();
    expect(editor.map).toBe(before);
    editor.startDrag('Move').end();
    expect(editor.undoLabel).toBeNull();
    expect(drag.update((start) => start)).toBe(false);
  });

  it('stops a drag at the last state that can be saved', () => {
    const editor = editorWith({ parts: [BLOCK] });
    const drag = editor.startDrag('Size');
    const size = (by: number): boolean =>
      drag.update((start) => withThings(start, pickThings(start, ['block-6']).flatMap((thing) => sizeThing(thing, { axis: 0, side: 'max' }, by) ?? [])));
    expect([size(-32), size(-63), size(-64), size(-200)]).toEqual([true, true, false, false]);
    drag.end();
    expect(thingsOf(editor.map).get('block-6')?.item).toMatchObject({ max: [1, 16, 64] });
  });

  it('puts the steps of a held key together, and forgets the oldest', () => {
    const editor = editorWith({ parts: [BLOCK] });
    const before = editor.map;
    const nudge = (joinsLast: boolean): void => {
      editor.change('Nudge', (map) => ({ map: withThings(map, pickThings(map, ['block-6']).map((thing) => moveThing(thing, [1, 0, 0]))) }), { joinsLast });
    };
    nudge(false);
    nudge(true);
    nudge(true);
    editor.undo();
    expect(editor.map).toBe(before);
    for (let step = 0; step < HISTORY_LIMIT + 20; step++) nudge(false);
    let steps = 0;
    while (editor.undoLabel !== null) {
      editor.undo();
      steps++;
    }
    expect(steps).toBe(HISTORY_LIMIT);
  });
});

describe('changes', () => {
  it('says why something can not be, and does nothing then', () => {
    const editor = editorWith({ parts: [BLOCK] });
    const before = editor.map;
    const thin = editor.change('Size', (map) => ({ map: replaceThing(map, 'block-6', { kind: 'part', item: { ...BLOCK, max: [0, 16, 64] } }) }));
    expect(thin).toEqual({ ok: false, message: 'Block "block-6": max x has to be more than min x. They are 0 and 0.' });
    const far = editor.change('Move', (map) => ({ map: replaceThing(map, 'block-6', { kind: 'part', item: { ...BLOCK, min: [65_500, 0, 0], max: [65_530, 16, 800], yaw: 45 } }) }));
    expect(far).toEqual({ ok: false, message: EDITOR_TEXT.tooFar });
    const title = editor.change('Title', (map) => changeSettings(map, { title: '' }));
    expect(title.ok).toBe(false);
    const twice = editor.change('Add', (map) => ({ map: { ...map, parts: [...map.parts, BLOCK] } }));
    expect(twice).toEqual({ ok: false, message: EDITOR_TEXT.sameId('block-6') });
    const prespeed = editor.change('Prespeed', (map) => changeSettings(map, { prespeed: -1 }));
    expect(prespeed.ok).toBe(false);
    expect(editor.map).toBe(before);
    expect(editor.undoLabel).toBeNull();
  });

  it('adds, copies and orders with ids that are free and can be read', () => {
    const editor = editorWith({ parts: [BLOCK], zones: EVERY_ZONE.filter(({ type }) => type === 'stage') });
    editor.change('Copy', (map) => duplicateItems(map, new Set(['block-6', 'zone-stage', spawnKey()]), [0, 0, -100]));
    expect([...editor.selection]).toEqual(['block-7', 'zone-stage-1']);
    expect(thingsOf(editor.map).get('zone-stage-1')?.item).toMatchObject({ min: [0, 0, 100], spawn: { at: [64, 0, 132] } });
    editor.change('Order', (map) => ({ map: reorderItem(map, 'zone-stage-1', -1) }));
    expect(editor.map.zones.map(({ id }) => id)).toEqual(['start', 'zone-stage', 'zone-stage-1', 'finish']);
    editor.change('Order', (map) => ({ map: reorderItem(map, 'zone-stage-1', -99) }));
    expect(editor.map.zones[0]?.id).toBe('zone-stage-1');
  });

  it('sets and takes out settings', () => {
    const editor = editorWith();
    expect(editor.change('Settings', (map) => changeSettings(map, { killY: -500, prespeed: null, checkpoints: true })).ok).toBe(true);
    expect(editor.map).toMatchObject({ killY: -500, prespeed: null, checkpoints: true });
    editor.change('Settings', (map) => changeSettings(map, { killY: undefined }));
    expect('killY' in editor.map).toBe(false);
  });

  it('keeps locked things out of moves and hidden ones out of the selection', () => {
    const editor = editorWith({ parts: [BLOCK] });
    editor.select(['block-6', 'floor', 'gone']);
    editor.lock(['floor'], true);
    expect([...editor.selection]).toEqual(['block-6', 'floor']);
    expect([...editor.unlocked()]).toEqual(['block-6']);
    editor.hide(['block-6'], true);
    expect([...editor.selection]).toEqual(['floor']);
    editor.selectAll();
    expect([...editor.selection]).toEqual([spawnKey(), 'start', 'finish']);
    editor.toggle(['start', 'block-6']);
    expect([...editor.selection].toSorted()).toEqual([spawnKey(), 'block-6', 'finish']);
  });
});

describe('the clipboard', () => {
  it('carries everything into another map', () => {
    const from = mapWith({ parts: EVERY_PART, zones: EVERY_ZONE, signs: [{ id: 'sign-1', text: 'a', at: [0, 0, 0], on: 'floor' }] });
    const keys = new Set(thingsOf(from).keys());
    const reading = readClipboard(writeClipboard(copyItems(from, keys)));
    if (!reading.ok) throw new Error(reading.message);
    const editor = new MapEditor(emptyMap('kz'));
    expect(editor.change('Paste', (map) => addItems(map, reading.items)).ok).toBe(true);
    for (const part of EVERY_PART) expect(editor.map.parts).toContainEqual(part);
    expect(readMap(writeMap(editor.map)).ok).toBe(true);
  });

  it('turns down everything else', () => {
    const wrong = { format: 'cs-movement-course', version: 1, parts: [{ ...BLOCK, max: [0, 0, 0] }], zones: [], signs: [] };
    for (const text of ['hello', '{}', '[1]', 'null', JSON.stringify(wrong)]) {
      expect(readClipboard(text)).toEqual({ ok: false, message: EDITOR_TEXT.notCopied });
    }
    expect(readClipboard(writeClipboard(NOTHING))).toEqual({ ok: false, message: EDITOR_TEXT.nothingCopied });
  });
});

describe('new things', () => {
  const landing: Landing = { at: [37, 0, -513], normal: [0, 1, 0], yaw: 80 };

  it.each(NEW_KINDS)('fit every mode and lie on the grid: %s', (kind) => {
    for (const mode of ['bhop', 'surf', 'kz'] as const) {
      for (const normal of [[0, 1, 0], [1, 0, 0], [0, 0, -1], [0, -1, 0]] as const) {
        const editor = new MapEditor(emptyMap(mode));
        const result = editor.change('Add', (map) => addItems(map, newItem(map, kind, { ...landing, normal }, 16)));
        expect(result).toEqual({ ok: true });
        expect(editor.selection.size).toBe(1);
        expect(readMap(writeMap(editor.map)).ok).toBe(true);
      }
    }
  });

  it('stand on the surface, or lean against the wall', () => {
    const map = emptyMap('bhop');
    expect(newItem(map, 'block', landing, 16).parts[0]).toMatchObject({ id: 'block-1', min: [-32, 0, -576], max: [96, 16, -448] });
    expect(newItem(map, 'ladder', { ...landing, at: [64, 100, -400], normal: [1, 0, 0] }, 16).parts[0]).toMatchObject({ min: [64, 24, -416], max: [72, 184, -384] });
  });

  it('cover the block they land on, when they are zones', () => {
    const top = { min: [0, -16, 0], max: [100, 0, 300] } as const;
    const map = emptyMap('bhop');
    const { zones } = newItem({ ...map, parts: [{ id: 'floor', type: 'block', ...top }] }, 'stage', { ...landing, top }, 16);
    expect(zones[0]).toMatchObject({ id: 'stage-1', min: [0, 0, 0], max: [100, 96, 300], spawn: { at: [50, 0, 150], yaw: -135 } });
  });
});

describe('picking', () => {
  it('finds what a ray goes through, the closest first', () => {
    const map = mapWith({ parts: [BLOCK, { ...BLOCK, id: 'block-under', min: [0, -64, 0], max: [64, -32, 64] }] });
    const hits = hitsAlong(map, { from: [32, 200, 32], along: [0, -1, 0] }, (key) => key === 'start');
    expect(hits.map(({ key, distance }) => [key, distance])).toEqual([['block-6', 184], ['floor', 200], ['block-under', 232]]);
    expect(hits[0]?.normal).toEqual([0, 1, 0]);
    expect(hitsAlong(map, { from: [32, 200, 32], along: [0, 1, 0] }, () => false)).toEqual([]);
  });

  it('hits the surface of a turned part and not its box', () => {
    const map = mapWith({ parts: [{ ...BLOCK, id: 'turned', min: [1000, 0, 0], max: [1100, 16, 100], yaw: 45 }] });
    const above = (x: number, z: number): string[] => hitsAlong(map, { from: [x, 100, z], along: [0, -1, 0] }, () => false).map(({ key }) => key);
    expect(above(1050, 50)).toEqual(['turned']);
    expect(above(1100, 100)).toEqual([]);
    expect(above(1050, 115)).toEqual(['turned']);
  });
});

/** Some of the maps have numbers with all the digits there are, and those can not be moved without a rest. */
function rounded(text: string): string {
  return text.replaceAll(/-?\d+\.\d{9,}/g, (number) => Number(number).toFixed(9));
}

it.each([...FIXTURE_TEXTS])('changes nothing in %s by moving it there and back', (_, text) => {
  const map = mustRead(text);
  const editor = new MapEditor(map);
  editor.selectAll();
  move(editor, [64, 0, -128]);
  move(editor, [-64, 0, 128]);
  expect(rounded(writeMap(editor.map))).toBe(rounded(writeMap(map)));
});
