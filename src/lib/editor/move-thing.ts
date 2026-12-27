import type { Box, Point } from '../geometry/geometry.types';
import type { MapPart, MapSpawn } from '../map-file/map-file.types';
import type { Item, Thing } from './editor.types';
import { plusPoint } from './exact';

export function moveBox<Value extends Box>(box: Value, by: Point): Value {
  return { ...box, min: plusPoint(box.min, by), max: plusPoint(box.max, by) };
}

export function movePart(part: MapPart, by: Point): MapPart {
  switch (part.type) {
    case 'hull':
      return { ...part, points: part.points.map((point) => plusPoint(point, by)) };
    case 'column':
    case 'ramp':
      return { ...part, at: plusPoint(part.at, by) };
    default:
      return moveBox(part, by);
  }
}

function moveSpawn(spawn: MapSpawn, by: Point): MapSpawn {
  return { ...spawn, at: plusPoint(spawn.at, by) };
}

/** Moves one thing. A stage and its spawn are two things, so that each can stand where it has to. */
export function moveThing(thing: Thing, by: Point): Thing {
  switch (thing.kind) {
    case 'part':
      return { kind: 'part', item: movePart(thing.item, by) };
    case 'zone':
      return { kind: 'zone', item: moveBox(thing.item, by) };
    case 'sign':
      return { kind: 'sign', item: { ...thing.item, at: plusPoint(thing.item.at, by) } };
    default:
      return { ...thing, item: moveSpawn(thing.item, by) };
  }
}

/** Moves something that is copied. A stage takes its spawn along. */
export function moveItem<Value extends Item>(item: Value, by: Point): Value;
export function moveItem(item: Item, by: Point): Item {
  if ('text' in item) return { ...item, at: plusPoint(item.at, by) };
  if (item.type === 'stage') return { ...moveBox(item, by), spawn: moveSpawn(item.spawn, by) };
  if (item.type === 'start' || item.type === 'finish' || item.type === 'reset') return moveBox(item, by);
  return movePart(item, by);
}
