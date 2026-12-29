import type { Vec3 } from '@unsurf/cs-movement';
import type { Point } from '../geometry/geometry.types';
import { add, dot, length, scale, subtract } from '../geometry/vector';
import type { BuiltRoom } from '../map/map.types';
import { openRoom } from '../overlook/open-room';
import { aimOf, boxesOf, cornersOf, lensOf, placeToSee } from '../overlook/overlook';
import type { Aim, Lens } from '../overlook/overlook';
import { SUN_DIRECTION } from '../render/render.config';
import type { View } from '../render/stage.types';
import { PICTURE, VIEW_CHOICE } from './picture.config';

/** Something to see: where to look for it, and how large it is. */
interface Thing {
  readonly corners: readonly Point[];
  /** Just over its middle. */
  readonly at: Point;
  readonly size: number;
}

export interface Choice {
  /** What to draw. It can be the map without the walls around it. */
  readonly room: BuiltRoom;
  readonly view: View;
}

const NOTHING: Vec3 = { x: 0, y: 0, z: 0 };

function vec([x, y, z]: Point): Vec3 {
  return { x, y, z };
}

/** In the order of a run, as far as that can be known: by the distance to the spawn. */
function thingsIn(room: BuiltRoom): readonly Thing[] {
  const { spawn } = room;
  return boxesOf(room)
    .map((box): Thing => {
      const { min, max } = box;
      const spread = [max.x - min.x, max.y - min.y, max.z - min.z].toSorted((a, b) => a - b);
      return { corners: cornersOf(box), at: [(min.x + max.x) / 2, max.y + 1, (min.z + max.z) / 2], size: spread[1] ?? 0 };
    })
    .toSorted((a, b) => length(subtract(a.at, spawn.at)) - length(subtract(b.at, spawn.at)));
}

function isOpen({ world }: BuiltRoom, from: Point, to: Point): boolean {
  const { fraction, startSolid } = world.trace(vec(from), vec(to), NOTHING, NOTHING);
  return !startSolid && fraction >= 1;
}

function isInPicture(way: Point, { right, up }: Aim, lens: Lens, depth: number): boolean {
  return depth > 0 && Math.abs(dot(way, right)) < lens.across * depth && Math.abs(dot(way, up)) < lens.high * depth;
}

/** How much of the map is seen, and how large. 0 for a camera in a wall or right in front of one. */
function worthOf(room: BuiltRoom, things: readonly Thing[], place: Point, aim: Aim, lens: Lens): number {
  const { ahead } = aim;
  if (!isOpen(room, place, add(place, scale(ahead, VIEW_CHOICE.free)))) return 0;
  const underTitle = -lens.high * (1 - 2 * VIEW_CHOICE.margins.bottom);
  let worth = 0;
  for (const { at, size } of things) {
    const way = subtract(at, place);
    const depth = dot(way, ahead);
    if (depth <= 0) continue;
    const share = size / (depth * lens.high * 2);
    const value = Math.min(1, share / VIEW_CHOICE.largeEnough) ** VIEW_CHOICE.sizePower;
    if (share > VIEW_CHOICE.tooLarge) worth -= VIEW_CHOICE.inTheWay;
    if (!isInPicture(way, aim, lens, depth)) worth -= value * VIEW_CHOICE.cutOff;
    else if (isOpen(room, place, at)) worth += dot(way, aim.up) < underTitle * depth ? -value * VIEW_CHOICE.hidden : value;
  }
  const { spawn } = room;
  const start: Point = [spawn.at[0], spawn.at[1] + 1, spawn.at[2]];
  const toStart = subtract(start, place);
  const hasStart = isInPicture(toStart, aim, lens, dot(toStart, ahead)) && isOpen(room, place, start);
  const lit = -dot(ahead, SUN_DIRECTION);
  return worth * (1 + VIEW_CHOICE.light * lit) * (hasStart ? 1 + VIEW_CHOICE.start : 1);
}

/** Every so many, so that a large map takes no longer than a small one. */
function some<Item>(items: readonly Item[], most: number): readonly Item[] {
  const step = Math.max(1, items.length / most);
  return Array.from({ length: Math.min(items.length, most) }, (_, index) => items[Math.floor(index * step)]).filter((item) => item !== undefined);
}

function viewFrom(room: BuiltRoom, [x, y, z]: Point, yaw: number, pitch: number, fov: number, isClear: boolean): View {
  return { x, y, z, yaw, pitch, fov, submerged: false, room: room.definition.id, isClear };
}

/** What a player sees at the start, a little higher. */
function fromStart(room: BuiltRoom): Choice {
  const { at: [x, y, z], yaw } = room.spawn;
  const { fov, height, pitch } = VIEW_CHOICE.fallback;
  return { room, view: viewFrom(room, [x, y + height, z], yaw, pitch, fov, false) };
}

/**
 * The view of a map for its picture: from outside and above, close enough to see what is in it. All of the map, or
 * the part around the start when the whole would be too small.
 */
export function chooseView(room: BuiltRoom): Choice {
  const open = openRoom(room);
  const things = thingsIn(open);
  const looked = some(things, VIEW_CHOICE.things);
  const lens = lensOf(VIEW_CHOICE.fov, PICTURE.width / PICTURE.height);
  const counts = new Set(VIEW_CHOICE.parts.map((part) => Math.min(things.length, Math.max(VIEW_CHOICE.leastThings, Math.ceil(things.length * part)))));
  let best: { readonly worth: number; readonly view: View } = { worth: looked.length * VIEW_CHOICE.leastSeen, view: fromStart(room).view };
  let isOutside = false;
  for (const count of counts) {
    const corners = things.slice(0, count).flatMap((thing) => thing.corners);
    for (const pitch of VIEW_CHOICE.pitches) {
      for (let step = 0; step < VIEW_CHOICE.yaws; step++) {
        const yaw = (step * 360) / VIEW_CHOICE.yaws + 180 / VIEW_CHOICE.yaws;
        const aim = aimOf(yaw, pitch);
        const place = placeToSee(corners, aim, lens, VIEW_CHOICE.margins);
        if (place === null) continue;
        const worth = worthOf(open, looked, place, aim, lens);
        if (worth <= best.worth) continue;
        best = { worth, view: viewFrom(open, place, yaw, pitch, VIEW_CHOICE.fov, true) };
        isOutside = true;
      }
    }
  }
  return { room: isOutside ? open : room, view: best.view };
}
