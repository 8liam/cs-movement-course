import type { Point } from '../../lib/geometry/geometry.types';
import { scale } from '../../lib/geometry/vector';
import { boundsOfAll, middleOf } from '../../lib/editor/bounds';
import { copyItems, countItems, duplicateItems, removeItems, reorderItem } from '../../lib/editor/commands';
import { EDITOR_TEXT } from '../../lib/editor/editor.config';
import type { Edit, Refusal, Thing } from '../../lib/editor/editor.types';
import { mirrorThing } from '../../lib/editor/mirror-thing';
import { moveThing } from '../../lib/editor/move-thing';
import { moveStage } from '../../lib/editor/stages';
import { thingsOf, withThings } from '../../lib/editor/things';
import { pivotOf, turnThing } from '../../lib/editor/turn-thing';
import { QUARTER } from '../../lib/editor-view/view.config';
import type { Command } from '../../lib/editor-view/tool.types';
import type { MapFile } from '../../lib/map-file/map-file.types';
import type { Workbench } from '../extensions.types';
import { COMMAND_TEXT, STEPS } from './commands.config';
import { viewWays } from './view-ways';

/** Everything that changes the map with a key. */
export function changeCommands({ editor, viewport, say }: Workbench): readonly Command[] {
  const { camera } = viewport;

  const change = (label: string, edit: (map: MapFile) => Edit | Refusal, joinsLast = false): void => {
    const result = editor.change(label, edit, { joinsLast });
    if (!result.ok) say(result.message);
  };
  /** Why nothing can be done with the selection, or null. */
  const trouble = (): string | null => {
    if (editor.selection.size === 0) return COMMAND_TEXT.nothing;
    return editor.unlocked().size === 0 ? EDITOR_TEXT.locked : null;
  };
  const eachThing = (label: string, edit: (thing: Thing) => Thing, joinsLast = false): void => {
    const reason = trouble();
    if (reason === null) change(label, (map) => ({ map: withThings(map, editor.movable().map(edit)) }), joinsLast);
    else say(reason);
  };
  const nudge = (way: Point) => (event?: KeyboardEvent): void => {
    if (editor.selection.size === 0) return;
    const by = scale(way, editor.grid);
    eachThing(STEPS.nudge, (thing) => moveThing(thing, by), event?.repeat === true);
  };
  const turn = (degrees: number) => (): void => {
    const box = boundsOfAll(editor.movable());
    const pivot = box === null ? null : pivotOf(box);
    eachThing(STEPS.turn, (thing) => (pivot === null ? thing : turnThing(thing, degrees, pivot)));
  };
  const mirror = (isAcross: boolean) => (): void => {
    const box = boundsOfAll(editor.movable());
    // Across the screen that is X, unless the view runs along X.
    const axis = (viewWays(camera).right[0] !== 0) === isAcross ? 0 : 2;
    const at = box === null ? 0 : middleOf(box)[axis];
    eachThing(STEPS.mirror, (thing) => mirrorThing(thing, axis, at));
  };
  const reorder = (by: number) => (): void => {
    const [key] = editor.selection;
    if (key === undefined) return;
    const thing = thingsOf(editor.map).get(key);
    // Other zones may lie between two stages in the file. Those do not count.
    const isStage = thing?.kind === 'zone' && thing.item.type === 'stage';
    change(STEPS.order, (map) => ({ map: isStage ? moveStage(map, key, by) : reorderItem(map, key, by) }));
  };
  const duplicate = (): void => {
    const keys = editor.selection;
    const box = boundsOfAll(editor.selected());
    if (box === null) say(COMMAND_TEXT.nothing);
    else if (countItems(copyItems(editor.map, keys)) === 0) say(COMMAND_TEXT.spawnNoCopy);
    else {
      const { up } = viewWays(camera);
      const axis = up[0] !== 0 ? 0 : up[1] !== 0 ? 1 : 2;
      // Right behind it, on the grid.
      const step = Math.ceil((box.max[axis] - box.min[axis]) / editor.grid) * editor.grid;
      change(STEPS.duplicate, (map) => duplicateItems(map, keys, scale(up, step)));
    }
  };
  const remove = (): void => {
    const reason = trouble();
    if (reason !== null) say(reason);
    else if (countItems(copyItems(editor.map, editor.unlocked())) === 0) say(COMMAND_TEXT.spawnStays);
    else change(STEPS.delete, (map) => removeItems(map, editor.unlocked()));
  };

  // See clipboard-keys.ts.
  const copying = { group: 'Change', isNative: true, run: () => undefined } as const;
  const arrows = { repeats: true, group: 'Change' } as const;
  return [
    { ...arrows, id: 'nudge-up', does: 'Move one step of the grid, along the view', shownKeys: '←, ↑, ↓, →', keys: [{ code: 'ArrowUp' }], run: (event) => nudge(viewWays(camera).up)(event) },
    { ...arrows, id: 'nudge-down', does: '', shownKeys: '', keys: [{ code: 'ArrowDown' }], run: (event) => nudge(scale(viewWays(camera).up, -1))(event) },
    { ...arrows, id: 'nudge-left', does: '', shownKeys: '', keys: [{ code: 'ArrowLeft' }], run: (event) => nudge(scale(viewWays(camera).right, -1))(event) },
    { ...arrows, id: 'nudge-right', does: '', shownKeys: '', keys: [{ code: 'ArrowRight' }], run: (event) => nudge(viewWays(camera).right)(event) },
    { ...arrows, id: 'nudge-higher', does: 'Move one step up or down', shownKeys: 'Page Up, Page Down', keys: [{ code: 'PageUp' }], run: nudge([0, 1, 0]) },
    { ...arrows, id: 'nudge-lower', does: '', shownKeys: '', keys: [{ code: 'PageDown' }], run: nudge([0, -1, 0]) },
    { id: 'turn-left', group: 'Change', does: 'Turn left by a quarter', keys: [{ code: 'KeyR', shift: false }], run: turn(QUARTER) },
    { id: 'turn-right', group: 'Change', does: 'Turn right by a quarter', keys: [{ code: 'KeyR', shift: true }], run: turn(-QUARTER) },
    { id: 'mirror', group: 'Change', does: 'Mirror, left for right', keys: [{ code: 'KeyM', shift: false }], run: mirror(true) },
    { id: 'mirror-depth', group: 'Change', does: 'Mirror, front for back', keys: [{ code: 'KeyM', shift: true }], run: mirror(false) },
    { id: 'duplicate', group: 'Change', does: 'Duplicate, right behind it', keys: [{ key: 'd', command: true }], run: duplicate },
    { ...copying, id: 'copy', does: 'Copy. Works between maps and in messages', keys: [{ key: 'c', command: true }] },
    { ...copying, id: 'cut', does: 'Cut', keys: [{ key: 'x', command: true }] },
    { ...copying, id: 'paste', does: 'Paste under the pointer', keys: [{ key: 'v', command: true, shift: false }] },
    { ...copying, id: 'paste-there', does: 'Paste in the same place', keys: [{ key: 'v', command: true, shift: true }] },
    { id: 'delete', group: 'Change', does: 'Delete', keys: [{ code: 'Delete' }, { code: 'Backspace' }], run: remove },
    { id: 'earlier', group: 'Change', does: 'Earlier in the list. For stages: played earlier', keys: [{ code: 'Comma' }], shownKeys: ',', run: reorder(-1) },
    { id: 'later', group: 'Change', does: 'Later in the list', keys: [{ code: 'Period' }], shownKeys: '.', run: reorder(1) },
  ];
}
