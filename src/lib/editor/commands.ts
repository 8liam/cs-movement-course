import type { Point } from '../geometry/geometry.types';
import type { MapFile, MapPart, MapSign, MapZone } from '../map-file/map-file.types';
import { readSettings } from './check';
import type { Edit, Item, Refusal, Thing, ThingKey } from './editor.types';
import { IdSource } from './new-id';
import { moveItem } from './move-thing';
import { withThings } from './things';

/** Things that are not in a map yet, or are copied out of one. */
export interface Items {
  readonly parts: readonly MapPart[];
  readonly zones: readonly MapZone[];
  readonly signs: readonly MapSign[];
}

function idsIn({ parts, zones, signs }: Items): string[] {
  return [...parts, ...zones, ...signs].map(({ id }) => id);
}

function withoutName<Value extends { name?: string }>(value: Value): Value {
  const plain = { ...value };
  delete plain.name;
  return plain;
}

/** Puts new things at the end of the lists. One whose id is taken gets the next free one, and no name twice. */
export function addItems(map: MapFile, items: Items, by: Point = [0, 0, 0]): Edit {
  const ids = new IdSource(map);
  const fresh = <Value extends Item>(item: Value): Value => {
    const moved = moveItem(item, by);
    const id = ids.keep(item.id);
    if (id === item.id) return moved;
    return withoutName({ ...moved, id });
  };
  const added = { parts: items.parts.map(fresh), zones: items.zones.map(fresh), signs: items.signs.map(fresh) };
  return {
    map: {
      ...map,
      parts: [...map.parts, ...added.parts],
      zones: [...map.zones, ...added.zones],
      signs: [...map.signs, ...added.signs],
    },
    selection: idsIn(added),
  };
}

/** Those of the names that stand for a part, a zone or a sign. A spawn can not be copied. */
export function copyItems({ parts, zones, signs }: MapFile, keys: ReadonlySet<ThingKey>): Items {
  const isIn = ({ id }: { readonly id: string }): boolean => keys.has(id);
  return { parts: parts.filter(isIn), zones: zones.filter(isIn), signs: signs.filter(isIn) };
}

/** The same as things, for whatever works with those. */
export function thingsIn({ parts, zones, signs }: Items): Thing[] {
  return [
    ...parts.map((item): Thing => ({ kind: 'part', item })),
    ...zones.map((item): Thing => ({ kind: 'zone', item })),
    ...signs.map((item): Thing => ({ kind: 'sign', item })),
  ];
}

export function countItems({ parts, zones, signs }: Items): number {
  return parts.length + zones.length + signs.length;
}

/** Copies stand beside what they were copied from, `by` further on. */
export function duplicateItems(map: MapFile, keys: ReadonlySet<ThingKey>, by: Point): Edit {
  return addItems(map, copyItems(map, keys), by);
}

/** A map always has its spawn, and a stage too, so those stay. */
export function removeItems(map: MapFile, keys: ReadonlySet<ThingKey>): Edit {
  const stays = ({ id }: { readonly id: string }): boolean => !keys.has(id);
  return { map: { ...map, parts: map.parts.filter(stays), zones: map.zones.filter(stays), signs: map.signs.filter(stays) }, selection: [] };
}

/** Puts another version of one thing in its place. It may have another id. */
export function replaceThing(map: MapFile, id: string, thing: Thing): MapFile {
  switch (thing.kind) {
    case 'part':
      return { ...map, parts: map.parts.map((item) => (item.id === id ? thing.item : item)) };
    case 'zone':
      return { ...map, zones: map.zones.map((item) => (item.id === id ? thing.item : item)) };
    case 'sign':
      return { ...map, signs: map.signs.map((item) => (item.id === id ? thing.item : item)) };
    default:
      return withThings(map, [thing]);
  }
}

function shiftIn<Value extends Item>(list: readonly Value[], id: string, by: number): readonly Value[] {
  const from = list.findIndex((item) => item.id === id);
  const item = list[from];
  if (item === undefined) return list;
  const to = Math.max(0, Math.min(list.length - 1, from + by));
  return to === from ? list : list.toSpliced(from, 1).toSpliced(to, 0, item);
}

/** Moves a thing up or down in its list. For stages that is the order they are played in. */
export function reorderItem(map: MapFile, id: string, by: number): MapFile {
  return { ...map, parts: shiftIn(map.parts, id, by), zones: shiftIn(map.zones, id, by), signs: shiftIn(map.signs, id, by) };
}

/** Changes what the map says about itself. A key that is `undefined` is taken out of the file. */
export function changeSettings(map: MapFile, change: Readonly<Record<string, unknown>>): Edit | Refusal {
  const { parts, zones, signs, ...top } = map;
  const reading = readSettings(Object.fromEntries(Object.entries({ ...top, ...change }).filter(([, value]) => value !== undefined)));
  if (!reading.ok) return { message: reading.problems[0]?.message ?? '' };
  return { map: { ...reading.value, parts, zones, signs } };
}
