import { expect, it } from 'vitest';
import { MapEditor } from '../lib/editor/map-editor';
import { EditorCamera } from '../lib/editor-view/camera';
import type { KeyChord } from '../lib/editor-view/tool.types';
import { mapWith } from '../lib/testing/map-files';
import { EXTENSIONS } from './extensions';
import type { Workbench } from './extensions.types';

// Commands ask for the rest only when they run, and none of them runs here.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a real one needs a page.
const bench = { editor: new MapEditor(mapWith({})), viewport: { camera: new EditorCamera() } } as unknown as Workbench;
const chords = EXTENSIONS.commands
  .flatMap((make) => make(bench))
  .flatMap(({ id, keys = [] }) => keys.map((chord) => ({ id, chord })));

/** A letter by its key. Both ways to name one mean the same key here. */
function keyOf({ code, key = '' }: KeyChord): string {
  return code ?? (/^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : key);
}

function areSame(a: KeyChord, b: KeyChord): boolean {
  const isShiftSame = a.shift === undefined || b.shift === undefined || a.shift === b.shift;
  return keyOf(a) === keyOf(b) && (a.command ?? false) === (b.command ?? false) && isShiftSame;
}

it('gives no key to two commands', () => {
  expect(chords.length).toBeGreaterThan(40);
  const twice = chords.flatMap((one, index) =>
    chords.slice(index + 1).filter(({ chord }) => areSame(one.chord, chord)).map(({ id }) => `${keyOf(one.chord)}: ${one.id} and ${id}`));
  expect(twice).toEqual([]);
});

it('gives no id to two commands', () => {
  const ids = EXTENSIONS.commands.flatMap((make) => make(bench)).map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
});
