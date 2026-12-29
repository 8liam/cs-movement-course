import { expect, it } from 'vitest';
import type { Point } from '../geometry/geometry.types';
import { readMap } from '../map-file/read-map';
import type { MapFile } from '../map-file/map-file.types';
import { writeMap } from '../map-file/write-map';
import { EVERY_PART, EVERY_ZONE } from '../testing/every-part';
import { seededRandom } from '../testing/fuzz';
import { mapWith } from '../testing/map-files';
import { boundsOfAll } from './bounds';
import { addItems, copyItems, duplicateItems, removeItems, reorderItem } from './commands';
import { copyDesk } from './copy-plan';
import { cornerChoice } from './corner-choice';
import type { Axis, Edit, Refusal, Thing } from './editor.types';
import { fieldsOf, readField, writeField } from './fields';
import { WHOLE_HOLE, pullHole } from './hole-shape';
import { moveCorners } from './hull-shape';
import { lineUp, spreadOut } from './line-up';
import { MapEditor } from './map-editor';
import { mirrorThing } from './mirror-thing';
import { moveThing } from './move-thing';
import { aimUp, moveEnd } from './mover-shape';
import { newItem } from './new-items';
import { NEW_KINDS } from './new-items.config';
import { chainRamp, fitRamp, withRampNumber } from './ramp-numbers';
import { RAMP_KEYS } from './ramp-numbers.config';
import { sizeThing } from './size-thing';
import { thingsOf, withThings } from './things';
import { pivotOf, turnThing } from './turn-thing';
import { readClipboard, writeClipboard } from './clipboard';

const STEPS = 150;
const SEEDS = [1, 2, 3, 4] as const;
/** Milliseconds. Copies of copies make large maps, and the machines of GitHub take three times as long as a laptop. */
const TIMEOUT = 30_000;
/** Fine ones, odd ones, and what nobody should type. */
const NUMBERS = [0, 1, -1, 0.125, 16, 45, 90, 128, -127.3, 359.999, 1e-9, 4000, 65_535, 65_536, -70_000, 1e9, -1e300, NaN, Infinity] as const;

/** A hand that does anything the editor can do, in any order. */
class WildHand {
  private readonly random: () => number;
  private readonly editor: MapEditor;

  constructor(editor: MapEditor, seed: number) {
    this.editor = editor;
    this.random = seededRandom(seed);
  }

  act(): void {
    const { editor } = this;
    const keys = [...thingsOf(editor.map).keys()];
    editor.select(Array.from({ length: this.below(3) + 1 }, () => this.oneOf(keys)));
    const actions = [
      () => this.pull((thing, far) => moveThing(thing, [far, -far / 2, this.far()])),
      () => this.pull((thing, far) => sizeThing(thing, { axis: this.oneOf<Axis>([0, 1, 2]), side: this.oneOf(['min', 'max']) }, far) ?? thing),
      () => this.pull((thing, far, pivot) => turnThing(thing, far, pivot)),
      () => this.pull((thing, far) => mirrorThing(thing, this.oneOf([0, 2]), far)),
      () => this.type(),
      () => this.type(),
      () => editor.change('new', (map) => placed(map, this.oneOf(NEW_KINDS), [this.far(), this.far(), this.far()], editor.grid)),
      () => editor.change('copy', (map) => duplicateItems(map, editor.selection, [this.far(), 0, 0])),
      () => editor.change('paste', (map) => pasted(map, editor.selection)),
      () => editor.change('order', (map) => ({ map: reorderItem(map, this.oneOf(keys), this.oneOf([-1, 1])) })),
      () => this.below(3) === 0 && editor.change('delete', (map) => removeItems(map, editor.selection)),
      () => this.pullNumber(),
      () => this.pullShape(),
      () => editor.change('next', (map) => nextRamp(map, editor.selected(), this.random() < 0.5)),
      () => this.repeat(),
      () => editor.change('line up', (map) => ({ map: lineUp(map, editor.movable(), this.oneOf<Axis>([0, 1, 2]), this.oneOf(['min', 'middle', 'max'])) })),
      () => editor.change('spread', (map) => ({ map: spreadOut(map, editor.movable(), this.oneOf<Axis>([0, 1, 2])) })),
      () => editor.undo(),
      () => editor.redo(),
    ];
    this.oneOf(actions)();
  }

  private below(count: number): number {
    return Math.floor(this.random() * count);
  }

  private oneOf<Value>(values: readonly Value[]): Value {
    const value = values[this.below(values.length)];
    if (value === undefined) throw new Error('There is nothing to choose from.');
    return value;
  }

  private far(): number {
    return this.random() < 0.1 ? this.oneOf([70_000, -130_000]) : Math.round((this.random() - 0.5) * 8000) / 8;
  }

  /** Several steps of one drag, that is let go or called off. */
  private pull(edit: (thing: Thing, far: number, pivot: Point) => Thing): void {
    const things = this.editor.movable();
    const box = boundsOfAll(things);
    if (box === null) return;
    const drag = this.editor.startDrag('pull');
    for (let step = 0; step < 3; step++) {
      const far = this.far();
      drag.update((map) => withThings(map, things.map((thing) => edit(thing, far, pivotOf(box)))));
    }
    if (this.random() < 0.2) drag.cancel();
    else drag.end();
  }

  /** Any number of a ramp, as its handles do it. */
  private pullNumber(): void {
    this.pull((thing, far) => {
      if (thing.kind !== 'part' || thing.item.type !== 'ramp') return thing;
      const key = this.oneOf(RAMP_KEYS);
      return { kind: 'part', item: withRampNumber(thing.item, key, fitRamp(thing.item, key, far, this.oneOf([null, 16])).value) };
    });
  }

  /** Corners of a free shape, the hole of a window, the way of a platform and the push of a booster. */
  private pullShape(): void {
    const { editor } = this;
    const choice = cornerChoice(editor);
    const { part } = choice;
    if (part !== null) {
      choice.choose([this.below(part.points.length)]);
      this.oneOf([() => choice.add(), () => choice.remove(), () => undefined])();
    }
    this.pull((thing, far) => {
      if (thing.kind !== 'part') return thing;
      const { item } = thing;
      if (item.type === 'hull') return { kind: 'part', item: moveCorners(item, new Set([this.below(item.points.length)]), [far, this.far(), 0]) };
      if (item.type === 'window') return { kind: 'part', item: pullHole(item, this.oneOf([[-1, 0], [1, 1], WHOLE_HOLE]), [far, this.far()], this.oneOf([null, 16]), 1) };
      if (item.type === 'platform') return { kind: 'part', item: moveEnd(item, [far, this.far(), 0]) };
      if (item.type === 'booster') return { kind: 'part', item: aimUp(item, far) };
      return thing;
    });
  }

  private repeat(): void {
    const desk = copyDesk(this.editor);
    desk.set({ count: this.below(4), by: [this.far(), 0, this.far()], turn: this.oneOf([0, 15, 90]), isRound: this.random() < 0.5 });
    desk.apply();
  }

  /** Types something into any field of one thing. */
  private type(): void {
    const [thing] = this.editor.selected();
    if (thing === undefined) return;
    const { path, type } = this.oneOf(fieldsOf([thing]));
    const isNumber = type === 'numbers' || typeof readField(thing, path) === 'number';
    const reading = writeField(thing, type === 'numbers' ? `${path}.${this.below(3)}` : path, isNumber ? this.oneOf(NUMBERS) : this.oneOf(['', 'a b', true, null]) ?? undefined);
    if (reading.ok) this.editor.change('type', (map) => ({ map: withThings(map, [reading.value]) }));
  }
}

function placed(map: MapFile, kind: (typeof NEW_KINDS)[number], at: Point, grid: number): Edit | Refusal {
  return addItems(map, newItem(map, kind, { at, normal: [0, 1, 0], yaw: 30 }, grid));
}

function nextRamp(map: MapFile, [thing]: readonly Thing[], keepsBend: boolean): Edit | Refusal {
  return thing?.kind === 'part' && thing.item.type === 'ramp' ? chainRamp(map, thing.item, keepsBend) : { message: 'Not a ramp.' };
}

function pasted(map: MapFile, keys: ReadonlySet<string>): Edit | Refusal {
  const reading = readClipboard(writeClipboard(copyItems(map, keys)));
  return reading.ok ? addItems(map, reading.items) : { message: reading.message };
}

it.each(SEEDS)('never holds a map that can not be saved and read again, whatever is done to it (%i)', (seed) => {
  const editor = new MapEditor(mapWith({ parts: EVERY_PART, zones: EVERY_ZONE }));
  const hand = new WildHand(editor, seed);
  let changes = 0;
  let last = editor.map;
  for (let step = 0; step < STEPS; step++) {
    hand.act();
    if (editor.map === last) continue;
    last = editor.map;
    changes += 1;
    const reading = readMap(writeMap(last));
    expect(reading.ok ? [] : reading.problems).toEqual([]);
    if (reading.ok) expect(reading.map).toEqual(last);
  }
  // Or else nothing was tried.
  expect(changes).toBeGreaterThan(STEPS / 4);
}, TIMEOUT);
