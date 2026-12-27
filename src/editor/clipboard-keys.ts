import type { Point } from '../lib/geometry/geometry.types';
import { boundsOf } from '../lib/geometry/convex';
import { boundsOfAll } from '../lib/editor/bounds';
import { readClipboard, writeClipboard } from '../lib/editor/clipboard';
import { addItems, copyItems, countItems, removeItems } from '../lib/editor/commands';
import type { Items } from '../lib/editor/commands';
import { EDITOR_TEXT } from '../lib/editor/editor.config';
import type { Thing } from '../lib/editor/editor.types';
import { minus, snap } from '../lib/editor/exact';
import type { Landing } from '../lib/editor/new-items';
import { COMMAND_TEXT, STEPS } from './commands/commands.config';
import type { Workbench } from './extensions.types';
import { typingIn } from './keyboard';

function thingsIn({ parts, zones, signs }: Items): Thing[] {
  return [
    ...parts.map((item): Thing => ({ kind: 'part', item })),
    ...zones.map((item): Thing => ({ kind: 'zone', item })),
    ...signs.map((item): Thing => ({ kind: 'sign', item })),
  ];
}

/** From where things were copied to where they land, in whole steps of the grid across, and flush on top. */
export function wayTo(items: Items, { at }: Landing, grid: number): Point {
  const box = boundsOfAll(thingsIn(items)) ?? boundsOf([at]);
  const across = (axis: 0 | 2): number => snap(at[axis] - (box.min[axis] + box.max[axis]) / 2, grid);
  return [across(0), minus(snap(at[1], 1 / 8), box.min[1]), across(2)];
}

/**
 * Copy, cut and paste, as the browser does them. So they need no permission, and what was copied can go
 * into another map, another tab or a message.
 */
export function listenToClipboard({ editor, viewport, say }: Workbench, isOn: () => boolean, signal: AbortSignal): void {
  let isShift = false;
  window.addEventListener('keydown', ({ shiftKey }) => {
    isShift = shiftKey;
  }, { capture: true, signal });

  /** Someone who marked text on the page wants that text. */
  const isElsewhere = (event: Event): boolean => !isOn() || typingIn(event.target) !== null || document.getSelection()?.isCollapsed === false;
  const copy = (event: ClipboardEvent): boolean => {
    if (isElsewhere(event) || event.clipboardData === null) return false;
    event.preventDefault();
    if (editor.selection.size === 0) {
      say(COMMAND_TEXT.nothing);
      return false;
    }
    const items = copyItems(editor.map, editor.selection);
    if (countItems(items) === 0) {
      say(COMMAND_TEXT.spawnNoCopy);
      return false;
    }
    event.clipboardData.setData('text/plain', writeClipboard(items));
    say(COMMAND_TEXT.copied(countItems(items)));
    return true;
  };

  document.addEventListener('copy', copy, { signal });
  document.addEventListener('cut', (event) => {
    if (!copy(event)) return;
    if (editor.unlocked().size === 0) say(EDITOR_TEXT.locked);
    else editor.change(STEPS.cut, (map) => removeItems(map, editor.unlocked()));
  }, { signal });
  document.addEventListener('paste', (event) => {
    if (isElsewhere(event) || event.clipboardData === null) return;
    event.preventDefault();
    const reading = readClipboard(event.clipboardData.getData('text/plain'));
    if (!reading.ok) {
      say(reading.message);
      return;
    }
    // With Shift it goes where it was copied, for the same place in another map.
    const by: Point = isShift ? [0, 0, 0] : wayTo(reading.items, viewport.landing(), editor.grid);
    const result = editor.change(STEPS.paste, (map) => addItems(map, reading.items, by));
    if (!result.ok) say(result.message);
  }, { signal });
}
