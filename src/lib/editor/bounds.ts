import { boundsOf } from '../geometry/convex';
import type { Box, Convex, Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { add } from '../geometry/vector';
import { shapeBounds } from '../map-file/lay-map';
import { layPart } from '../map-file/lay-part';
import type { MapPart, MapSign } from '../map-file/map-file.types';
import { LABEL_SIZE } from '../room/room.config';
import type { LaidParts } from '../room/room.types';
import { SIGN_BOX, SPAWN_BOX } from './editor.config';
import type { Thing } from './editor.types';

/** A part never changes, so it is laid out once for the picture, the mouse and the checks. */
const LAID = new WeakMap<MapPart, { readonly laid: LaidParts; readonly bounds: Box }>();

export function laidPart(part: MapPart): { readonly laid: LaidParts; readonly bounds: Box } {
  const known = LAID.get(part);
  if (known !== undefined) return known;
  const laid = layPart(part);
  const bounds = shapeBounds(laid);
  if (bounds === null) throw new Error(`The part "${part.id}" takes up no space.`);
  const entry = { laid, bounds };
  LAID.set(part, entry);
  return entry;
}

/** Everything of a part that can be seen, whatever it is to a player. */
export function shapesOf({ solids, ladders, water, platforms, boosters }: LaidParts): readonly Convex[] {
  return [...solids, ...ladders, ...water, ...platforms, ...boosters];
}

/** Roughly where the text is. The renderer measures it, this only has to be good enough to click on. */
export function signCorners({ text, at, on, yaw = 0, size = LABEL_SIZE, align = 'center' }: MapSign): Point[] {
  const lines = text.split('\n');
  const width = Math.max(...lines.map((line) => line.length), 1) * size * SIGN_BOX.letter;
  const height = lines.length * size * SIGN_BOX.line;
  const left = { left: 0, center: -width / 2, right: -width }[align];
  const turn = turnerOf(yaw);
  const corner = (across: number, up: number): Point => add(at, turn(on === 'floor' ? [across, 0, -up] : [across, up, 0]));
  return [
    corner(left, -height / 2),
    corner(left + width, -height / 2),
    corner(left + width, height / 2),
    corner(left, height / 2),
  ];
}

/** The box around something, along the axes of the world. */
export function thingBounds(thing: Thing): Box {
  switch (thing.kind) {
    case 'part':
      return laidPart(thing.item).bounds;
    case 'zone':
      return { min: thing.item.min, max: thing.item.max };
    case 'sign': {
      const { min, max } = boundsOf(signCorners(thing.item));
      const { thickness } = SIGN_BOX;
      return { min: [min[0] - thickness, min[1] - thickness, min[2] - thickness], max: [max[0] + thickness, max[1] + thickness, max[2] + thickness] };
    }
    default: {
      const [x, y, z] = thing.item.at;
      const { halfWidth, height } = SPAWN_BOX;
      return { min: [x - halfWidth, y, z - halfWidth], max: [x + halfWidth, y + height, z + halfWidth] };
    }
  }
}

/** The box around several things, or null for none. */
export function boundsOfAll(things: Iterable<Thing>): Box | null {
  const corners = [...things].flatMap((thing) => {
    const { min, max } = thingBounds(thing);
    return [min, max];
  });
  return corners.length === 0 ? null : boundsOf(corners);
}

export function middleOf({ min, max }: Box): Point {
  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
}

/** The corner or point whose coordinates are written in the file, which is the one that is put on the grid. */
export function anchorOf(thing: Thing): Point {
  const { item } = thing;
  if ('at' in item) return item.at;
  if ('min' in item) return item.min;
  return boundsOf(item.points).min;
}
