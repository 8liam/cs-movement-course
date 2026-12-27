import type { Convex, Box, Point } from '../geometry/geometry.types';
import { add, cross, dot, length, scale, subtract } from '../geometry/vector';
import type { MapFile } from '../map-file/map-file.types';
import { laidPart, signCorners, thingBounds } from './bounds';
import type { Thing, ThingKey } from './editor.types';
import { thingsOf } from './things';

/** A line of sight. The direction has a length of 1. */
export interface Ray {
  readonly from: Point;
  readonly along: Point;
}

/** Where a ray meets something. */
export interface Hit {
  readonly key: ThingKey;
  readonly thing: Thing;
  /** Units from the start of the ray. */
  readonly distance: number;
  /** Away from the surface that was hit. */
  readonly normal: Point;
}

interface Meeting {
  readonly distance: number;
  readonly normal: Point;
}

/** A ray that runs along a plane never crosses it. */
const PARALLEL = 1e-12;
/** What lies on a surface is not behind it, up to so many units. */
const COVER_ROOM = 2;

/** Where a ray enters what lies behind all of these planes. Null when it misses, or starts inside. */
function enter({ from, along }: Ray, planes: Iterable<readonly [normal: Point, distance: number]>): Meeting | null {
  let [near, far] = [-Infinity, Infinity];
  let facing: Point = [0, 1, 0];
  for (const [normal, distance] of planes) {
    const speed = dot(normal, along);
    const room = distance - dot(normal, from);
    if (Math.abs(speed) < PARALLEL) {
      if (room < 0) return null;
      continue;
    }
    const at = room / speed;
    if (speed < 0) {
      if (at > near) {
        near = at;
        facing = normal;
      }
    } else if (at < far) far = at;
    if (near > far) return null;
  }
  return near >= 0 && near <= far ? { distance: near, normal: facing } : null;
}

function* boxPlanes({ min, max }: Box): Generator<readonly [Point, number]> {
  yield [[1, 0, 0], max[0]];
  yield [[-1, 0, 0], -min[0]];
  yield [[0, 1, 0], max[1]];
  yield [[0, -1, 0], -min[1]];
  yield [[0, 0, 1], max[2]];
  yield [[0, 0, -1], -min[2]];
}

export function meetBox(ray: Ray, box: Box): Meeting | null {
  return enter(ray, boxPlanes(box));
}

function* convexPlanes({ faces }: Convex): Generator<readonly [Point, number]> {
  for (const { normal, points: [on] } of faces) if (on !== undefined) yield [normal, dot(normal, on)];
}

/** Is any of the box in front of the ray? Quicker than looking for the spot. */
function mayMeet({ from, along }: Ray, { min, max }: Box): boolean {
  let [near, far] = [0, Infinity];
  for (const axis of [0, 1, 2] as const) {
    const speed = along[axis];
    if (Math.abs(speed) < PARALLEL) {
      if (from[axis] < min[axis] || from[axis] > max[axis]) return false;
      continue;
    }
    const [a, b] = [(min[axis] - from[axis]) / speed, (max[axis] - from[axis]) / speed];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return false;
  }
  return true;
}

function closest(meetings: Iterable<Meeting | null>): Meeting | null {
  let best: Meeting | null = null;
  for (const meeting of meetings) if (meeting !== null && (best === null || meeting.distance < best.distance)) best = meeting;
  return best;
}

function meetThing(ray: Ray, thing: Thing): Meeting | null {
  const bounds = thingBounds(thing);
  if (!mayMeet(ray, bounds)) return null;
  if (thing.kind === 'part') {
    const { laid: { solids, ladders, water } } = laidPart(thing.item);
    return closest([...solids, ...ladders, ...water].map((piece) => enter(ray, convexPlanes(piece))));
  }
  if (thing.kind === 'sign') {
    // The box around a turned sign is much larger than the sign.
    const [a, b, c, d] = signCorners(thing.item);
    if (a === undefined || b === undefined || c === undefined || d === undefined) return null;
    return meetPane(ray, [a, b, c, d]);
  }
  return meetBox(ray, bounds);
}

/** A flat piece with four square corners, from either side. */
function meetPane({ from, along }: Ray, [a, b, , d]: readonly [Point, Point, Point, Point]): Meeting | null {
  const [right, up] = [subtract(b, a), subtract(d, a)];
  const normal = cross(right, up);
  const speed = dot(normal, along);
  if (Math.abs(speed) < PARALLEL) return null;
  const distance = dot(normal, subtract(a, from)) / speed;
  if (distance < 0) return null;
  const on = subtract(pointOn({ from, along }, distance), a);
  const [u, v] = [dot(on, right) / dot(right, right), dot(on, up) / dot(up, up)];
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { distance, normal } : null;
}

/** Everything a ray goes through, the closest first. */
export function hitsAlong(map: MapFile, ray: Ray, isOff: (key: ThingKey) => boolean): Hit[] {
  const hits: Hit[] = [];
  for (const [key, thing] of thingsOf(map)) {
    if (isOff(key)) continue;
    const meeting = meetThing(ray, thing);
    if (meeting !== null) hits.push({ key, thing, ...meeting });
  }
  return hits.toSorted((a, b) => a.distance - b.distance);
}

/** Is anything that can not be seen through between two points? Glass and water hide nothing. */
export function isCovered(map: MapFile, from: Point, to: Point, isOff: (key: ThingKey) => boolean): boolean {
  const way = subtract(to, from);
  const far = length(way);
  if (far <= COVER_ROOM) return false;
  const ray = { from, along: scale(way, 1 / far) };
  return map.parts.some((item) => {
    if (item.type === 'water' || ('surface' in item && item.surface === 'glass') || isOff(item.id)) return false;
    const meeting = meetThing(ray, { kind: 'part', item });
    return meeting !== null && meeting.distance < far - COVER_ROOM;
  });
}

export function pointOn({ from, along }: Ray, distance: number): Point {
  return add(from, scale(along, distance));
}
