import type { MapFile, MapSpawn } from '../map-file/map-file.types';
import { FIRST_STAGE, SPAWN_MARK, THING_NAMES } from './editor.config';
import type { Thing, ThingKey } from './editor.types';

/** The name of the spawn of a map, or of that of a stage. */
export function spawnKey(stageId = ''): ThingKey {
  return `${SPAWN_MARK}${stageId}`;
}

export function keyOf(thing: Thing): ThingKey {
  return thing.kind === 'spawn' ? spawnKey(thing.stage?.id) : thing.item.id;
}

/** A map never changes, so what was found in one holds. */
const INDEXES = new WeakMap<MapFile, ReadonlyMap<ThingKey, Thing>>();

/** Everything in a map by its name: the spawn, then the parts, zones and signs as they are in the file. */
export function thingsOf(map: MapFile): ReadonlyMap<ThingKey, Thing> {
  const known = INDEXES.get(map);
  if (known !== undefined) return known;
  const things = new Map<ThingKey, Thing>([[spawnKey(), { kind: 'spawn', item: map.spawn }]]);
  for (const item of map.parts) things.set(item.id, { kind: 'part', item });
  let number = FIRST_STAGE;
  for (const item of map.zones) {
    if (item.type !== 'stage') {
      things.set(item.id, { kind: 'zone', item });
      continue;
    }
    things.set(item.id, { kind: 'zone', item, number });
    things.set(spawnKey(item.id), { kind: 'spawn', item: item.spawn, stage: item, number });
    number++;
  }
  for (const item of map.signs) things.set(item.id, { kind: 'sign', item });
  INDEXES.set(map, things);
  return things;
}

/** Those of the names that stand for something, in the order of the map. */
export function pickThings(map: MapFile, keys: Iterable<ThingKey>): Thing[] {
  const wanted = keys instanceof Set ? keys : new Set(keys);
  return [...thingsOf(map)].flatMap(([key, thing]) => (wanted.has(key) ? [thing] : []));
}

function swap<Value extends { readonly id: string }>(list: readonly Value[], changed: ReadonlyMap<string, Value>): readonly Value[] {
  return changed.size === 0 ? list : list.map((item) => changed.get(item.id) ?? item);
}

/** The map with other versions of things that are in it. Their ids have to be the same. */
export function withThings(map: MapFile, changed: Iterable<Thing>): MapFile {
  const parts = new Map<string, MapFile['parts'][number]>();
  const zones = new Map<string, MapFile['zones'][number]>();
  const signs = new Map<string, MapFile['signs'][number]>();
  const spawns = new Map<string, MapSpawn>();
  let { spawn } = map;
  for (const thing of changed) {
    if (thing.kind === 'part') parts.set(thing.item.id, thing.item);
    else if (thing.kind === 'zone') zones.set(thing.item.id, thing.item);
    else if (thing.kind === 'sign') signs.set(thing.item.id, thing.item);
    else if (thing.stage === undefined) spawn = thing.item;
    else spawns.set(thing.stage.id, thing.item);
  }
  let zoneList = swap(map.zones, zones);
  // A stage and its spawn can both have changed. The box comes from one and the spawn from the other.
  if (spawns.size > 0) {
    zoneList = zoneList.map((zone) => {
      const own = spawns.get(zone.id);
      return own === undefined || zone.type !== 'stage' ? zone : { ...zone, spawn: own };
    });
  }
  return { ...map, spawn, parts: swap(map.parts, parts), zones: zoneList, signs: swap(map.signs, signs) };
}

/** What a person calls it. Stages and their spawns go by their number. */
export function nameOf(thing: Thing): string {
  if (thing.kind === 'spawn') {
    if (thing.stage === undefined) return THING_NAMES.spawn;
    return thing.number === undefined ? THING_NAMES.spawnOf(thing.stage.id) : THING_NAMES.stageSpawn(thing.number);
  }
  if (thing.kind === 'zone' && thing.number !== undefined) return THING_NAMES.stage(thing.number, thing.item.name);
  return thing.item.name ?? thing.item.id;
}
