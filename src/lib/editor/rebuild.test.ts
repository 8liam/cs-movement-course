import { expect, it } from 'vitest';
import { holeHandles } from '../editor-view/hole-handles';
import { rampHandles } from '../editor-view/ramp-handles';
import { RAMP_SHARES } from '../editor-view/ramp-handles.config';
import type { HandleSource } from '../editor-view/tool.types';
import type { Point } from '../geometry/geometry.types';
import { add, scale, subtract } from '../geometry/vector';
import { emptyMap } from '../map-file/empty-map';
import { layMap } from '../map-file/lay-map';
import { mapHash } from '../map-file/map-hash';
import type { RampPart } from '../map-file/map-file.types';
import { wallSize } from '../map-file/part-checks';
import { EditorHand } from '../testing/editor-hand';
import { FIXTURE_TEXTS, mustRead } from '../testing/map-files';
import { addItems, changeSettings, removeItems, replaceThing } from './commands';
import type { EditResult, Thing } from './editor.types';
import { fieldsOf, readField, writeField } from './fields';
import { onWall } from './hole-shape';
import type { WindowPart } from './hole-shape';
import { MapEditor } from './map-editor';
import { newItem } from './new-items';
import type { NewKind } from './new-items.config';
import { rampCursor, rampNumber } from './ramp-numbers';
import type { RampKey } from './ramp-numbers.config';
import { thingsOf } from './things';

const LEVEL = 'surf-orbit';
/** Nobody needs more pulls than this for one number: a rough one, and closer up an exact one. */
const MOST_PULLS = 6;
const SWEEP = { step: 2, most: 180 } as const;

const must = (result: EditResult): void => {
  if (!result.ok) throw new Error(result.message);
};

/** Somebody who has the plan of a level beside the editor and builds it one thing after the other. */
class Builder {
  readonly editor = new MapEditor(emptyMap('surf'));
  /** How many numbers and words were typed, and how many numbers were pulled, by their names. */
  readonly typed = new Map<string, number>();
  readonly pulled = new Map<string, number>();
  private readonly hand = new EditorHand(this.editor);

  constructor() {
    const { editor } = this;
    editor.selectAll();
    must(editor.change('Clear', (map) => removeItems(map, editor.selection)));
  }

  /** Puts a new thing into the map with the palette, and makes it like the one in the plan. */
  add(goal: Thing): void {
    const { editor } = this;
    const isAlongZ = goal.kind === 'part' && goal.item.type === 'window' && goal.item.max[2] - goal.item.min[2] > goal.item.max[0] - goal.item.min[0];
    must(editor.change('New', (map) => addItems(map, newItem(map, kindOf(goal), { at: [0, 0, 0], normal: [0, 1, 0], yaw: isAlongZ ? 90 : 0 }, editor.grid))));
    const isPulled = (path: string): boolean => path.startsWith('hole') || (goal.kind === 'part' && goal.item.type === 'ramp' && pulledBy(goal.item).some((key) => key === path));
    this.typeAll(goal, (path) => !isPulled(path));
    if (goal.kind !== 'part') return;
    if (goal.item.type === 'ramp') for (const key of pulledBy(goal.item)) this.pullRamp(goal.item, key);
    if (goal.item.type === 'window') this.pullHole(goal.item);
  }

  /** Types whatever is not the same yet, field by field from the top. */
  typeAll(goal: Thing, isWanted: (path: string) => boolean = () => true): void {
    for (const field of fieldsOf([this.thing])) {
      const paths = field.type === 'numbers' ? field.names.map((_, index) => `${field.path}.${index}`) : [field.path];
      for (const path of paths) if (isWanted(path)) this.type(path, readField(goal, path));
    }
  }

  private type(path: string, value: ReturnType<typeof readField>): void {
    const { thing } = this;
    if (readField(thing, path) === value) return;
    const reading = writeField(thing, path, value);
    if (!reading.ok) throw new Error(`${path}: ${reading.problems[0]?.message ?? ''}`);
    const [key] = this.editor.selection;
    must(this.editor.change('Type', (map) => ({
      map: replaceThing(map, key ?? '', reading.value),
      selection: [reading.value.kind === 'spawn' ? (key ?? '') : reading.value.item.id],
    })));
    count(this.typed, path.split('.')[0] ?? path);
  }

  private get thing(): Thing {
    const [thing] = this.editor.selected();
    if (thing === undefined) throw new Error('Nothing is selected.');
    return thing;
  }

  private get ramp(): RampPart {
    const { thing } = this;
    if (thing.kind !== 'part' || thing.item.type !== 'ramp') throw new Error('Not a ramp.');
    return thing.item;
  }

  private get wall(): WindowPart {
    const { thing } = this;
    if (thing.kind !== 'part' || thing.item.type !== 'window') throw new Error('Not a window.');
    return thing.item;
  }

  private pullRamp(goal: RampPart, key: RampKey): void {
    const wanted = rampNumber(goal, key);
    if (rampNumber(this.ramp, key) === wanted) return;
    if (key === 'turn' || key === 'yaw') this.swing(key, wanted);
    else this.pullTo(viewOf(goal, key), rampHandles, `ramp-${key}`, 4, () => rampNumber(this.ramp, key) === wanted, () => reachOf(this.ramp, key, wanted));
    count(this.pulled, key);
  }

  private pullHole(goal: WindowPart): void {
    for (const [grip, end] of [['1,1', 'max'], ['-1,-1', 'min']] as const) {
      const isThere = (): boolean => this.wall.hole[end].every((value, index) => value === goal.hole[end][index]);
      if (isThere()) continue;
      this.pullTo(wallSize(goal).isAlongX ? 'front' : 'side', holeHandles, `hole-${grip}`, 2, isThere, () => [onWall(this.wall, this.wall.hole[end], 1), onWall(this.wall, goal.hole[end], 1)]);
      count(this.pulled, 'hole');
    }
  }

  /** Pulls in a flat view from where it is to where it should be, and again from closer up when a pixel was too rough. */
  private pullTo(view: 'front' | 'side', source: HandleSource, id: string, grid: number, isThere: () => boolean, way: () => readonly [Point, Point]): void {
    const { editor, hand } = this;
    editor.setGrid(grid);
    for (let pulls = 0; !isThere(); pulls++) {
      if (pulls === MOST_PULLS) throw new Error(`${[...editor.selection].join()}: ${id} does not get there.`);
      const [from, to] = way();
      hand.look(view, [from, to]);
      const [a, b] = [hand.spot(from), hand.spot(to)];
      const grip = hand.grab(source, id);
      grip.dragging.move(hand.pointer({ x: grip.from.x + b.x - a.x, y: grip.from.y + b.y - a.y }));
      grip.dragging.end();
    }
  }

  /** Goes around the start of the ramp from above, until the note says the right number. */
  private swing(key: 'turn' | 'yaw', wanted: number): void {
    const { hand } = this;
    const { at, length } = this.ramp;
    hand.look('top', [add(at, [length, 0, length]), subtract(at, [length, 0, length])]);
    const pivot = hand.spot(at);
    const { from, dragging } = hand.grab(rampHandles, `ramp-${key}`);
    const [x, y] = [from.x - pivot.x, from.y - pivot.y];
    for (let degrees = 0; rampNumber(this.ramp, key) !== wanted; degrees += SWEEP.step) {
      if (degrees > SWEEP.most) throw new Error(`${this.ramp.id}: ${key} stops at ${rampNumber(this.ramp, key)}. ${dragging.note?.() ?? ''}`);
      const angle = (degrees * Math.sign(wanted) * Math.PI) / 180;
      const spot = { x: pivot.x + x * Math.cos(angle) + y * Math.sin(angle), y: pivot.y - x * Math.sin(angle) + y * Math.cos(angle) };
      dragging.move(hand.pointer({ x: Math.round(spot.x), y: Math.round(spot.y) }));
    }
    dragging.end();
  }
}

function count(list: Map<string, number>, name: string): void {
  list.set(name, (list.get(name) ?? 0) + 1);
}

function kindOf(thing: Thing): NewKind {
  switch (thing.kind) {
    case 'part':
      return thing.item.type === 'ramp' ? `ramp-${thing.item.face}` : thing.item.type;
    case 'zone':
      return thing.item.type;
    case 'sign':
      return `${thing.item.on}-sign`;
    default:
      throw new Error('A map has its spawn already.');
  }
}

function isOn(value: number, step: number): boolean {
  return Math.abs(value / step - Math.round(value / step)) < 1e-9;
}

/** The numbers of a ramp that lie on the stops of its handles. The others have to be typed. */
function pulledBy(goal: RampPart): readonly RampKey[] {
  // First what gives a bend its room, and the bend itself last.
  return (['yaw', 'length', 'width', 'back', 'steepness', 'fall', 'fallAtEnd', 'turn'] as const).filter((key) => {
    const value = rampNumber(goal, key);
    if (key === 'fallAtEnd') return goal.fallAtEnd !== undefined && isOn(value, 0.05);
    return isOn(value, key === 'yaw' ? 15 : key === 'turn' ? 5 : key === 'fall' || key === 'steepness' ? 0.05 : 4);
  });
}

/** The flat view that shows what a handle does. */
function viewOf({ yaw }: RampPart, key: RampKey): 'front' | 'side' {
  const isAlong = key === 'length' || key === 'fall' || key === 'fallAtEnd';
  return isAlong === (yaw === 90) ? 'front' : 'side';
}

/** From where the point under a handle is to where it is when the number is right. */
function reachOf(part: RampPart, key: RampKey, wanted: number): readonly [Point, Point] {
  const { at, yaw } = rampCursor(part, 1);
  if (key === 'length') return [at, add(part.at, scale(subtract(at, part.at), wanted / part.length))];
  if (key === 'fall') return [at, add(at, [0, (part.fall - wanted) * part.length, 0])];
  if (key === 'fallAtEnd') return [at, add(at, [0, ((rampNumber(part, key) - wanted) * part.length) / 2, 0])];
  if (key === 'turn' || key === 'yaw' || (yaw !== 0 && yaw !== 180 && yaw !== 90)) throw new Error('This is pulled before the ramp bends.');
  const more = wanted - rampNumber(part, key);
  const side = part.face === 'right' ? 1 : -1;
  const out: Point = yaw === 90 ? [0, 0, -side] : yaw === 180 ? [-side, 0, 0] : [side, 0, 0];
  const foot = add(rampCursor(part, RAMP_SHARES[key]).at, add(scale(out, key === 'back' ? -rampNumber(part, key) : part.width), [0, -part.width * part.steepness, 0]));
  if (key === 'steepness') return [foot, add(foot, [0, -more * part.width, 0])];
  return [foot, add(foot, add(scale(out, key === 'back' ? -more : more), key === 'width' ? [0, -more * part.steepness, 0] : [0, 0, 0]))];
}

it('builds a technical level again to the last digit, from a map with nothing in it', () => {
  const plan = mustRead(FIXTURE_TEXTS.get(LEVEL) ?? '');
  const builder = new Builder();
  const { editor } = builder;
  expect(editor.map.parts).toEqual([]);

  const { parts, zones, signs, version: _version, spawn: _spawn, ...settings } = plan;
  must(editor.change('Settings', (map) => changeSettings(map, settings)));
  for (const [key, thing] of thingsOf(plan)) {
    if (thing.kind !== 'spawn') builder.add(thing);
    else if (thing.stage === undefined) {
      editor.select([key]);
      builder.typeAll(thing);
    }
  }

  expect(editor.map.parts).toEqual(parts);
  expect(editor.map.zones).toEqual(zones);
  expect(editor.map.signs).toEqual(signs);
  expect(mapHash(layMap(editor.map, LEVEL))).toBe(mapHash(layMap(plan, LEVEL)));
  expect({ pulled: Object.fromEntries(builder.pulled), typed: Object.fromEntries(builder.typed) }).toMatchInlineSnapshot(`
    {
      "pulled": {
        "back": 25,
        "fall": 18,
        "fallAtEnd": 8,
        "hole": 26,
        "length": 21,
        "turn": 4,
        "width": 4,
        "yaw": 3,
      },
      "typed": {
        "at": 94,
        "fall": 4,
        "fallsBelow": 7,
        "id": 84,
        "isWarp": 7,
        "length": 4,
        "name": 66,
        "place": 155,
        "size": 154,
        "spawn": 14,
        "surface": 37,
        "text": 9,
        "tone": 1,
        "yaw": 8,
      },
    }
  `);
});
