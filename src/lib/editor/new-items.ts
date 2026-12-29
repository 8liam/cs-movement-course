import { HULL_HALF_WIDTH, HULL_STAND_HEIGHT } from '@unsurf/cs-movement';
import type { Box, Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { scale } from '../geometry/vector';
import type { MapFile, MapPart, MapSign, MapZone, PartOf, Rise } from '../map-file/map-file.types';
import { laidPart } from './bounds';
import type { Items } from './commands';
import { FIRST_STAGE } from './editor.config';
import type { Axis } from './editor.types';
import { minus, plus, snap, tidyPoint } from './exact';
import { IdSource } from './new-id';
import { spawnFor, stagesOf } from './stages';
import { AHEAD, BEND_TURN, COLUMN_SIDES, HOLE_RIM, HULL_TAPER, NEW_SIZES, NEW_TEXT, PLATFORM_TIME, STAIR_STEPS, ZONE_FIT, ZONE_SIZE } from './new-items.config';
import type { NewKind } from './new-items.config';
import { plainYaw, quartersOf, withYaw } from './turn-thing';

/** Where a new thing goes. */
export interface Landing {
  readonly at: Point;
  /** Away from the surface it lands on. Up when there is none. */
  readonly normal: Point;
  /** The way the person looks, in degrees. */
  readonly yaw: number;
  /** The block it lands on, when it is on top of one that lies along the axes. */
  readonly top?: Box;
  /** There is nothing there, so the height is a guess. */
  readonly isInAir?: true;
}

const RISE_AHEAD = ['north', 'west', 'south', 'east'] as const satisfies readonly Rise[];
const NO_ITEMS: Items = { parts: [], zones: [], signs: [] };

function quarterYaw(yaw: number): number {
  return plainYaw(Math.round(yaw / 90) * 90);
}

function riseAhead(yaw: number): Rise {
  return RISE_AHEAD[quartersOf(quarterYaw(yaw)) ?? 0];
}

/** The axis a surface looks along most. */
function mainAxis([x, y, z]: Point): Axis {
  if (Math.abs(y) >= Math.abs(x) && Math.abs(y) >= Math.abs(z)) return 1;
  return Math.abs(x) > Math.abs(z) ? 0 : 2;
}

/** A box with one side on the surface and the others on the grid. */
function boxAt({ at, normal, yaw }: Landing, [across, up, along]: Point, grid: number): Box {
  const isTurned = (quartersOf(quarterYaw(yaw)) ?? 0) % 2 === 1;
  const size: Point = isTurned ? [along, up, across] : [across, up, along];
  const flush = mainAxis(normal);
  const low = (axis: Axis): number => {
    if (axis === flush) return normal[axis] >= 0 ? snap(at[axis], 1 / 8) : minus(snap(at[axis], 1 / 8), size[axis]);
    return snap(at[axis] - size[axis] / 2, grid);
  };
  const min: Point = [low(0), low(1), low(2)];
  return { min, max: [plus(min[0], size[0]), plus(min[1], size[1]), plus(min[2], size[2])] };
}

/** On a wall a flat thing leans against it, and elsewhere it faces the person. */
function facing(landing: Landing): Landing {
  const { normal: [x, y, z] } = landing;
  if (mainAxis([x, y, z]) === 1) return landing;
  const isAlongX = Math.abs(x) > Math.abs(z);
  return { ...landing, yaw: isAlongX ? (x > 0 ? 90 : -90) : z > 0 ? 0 : 180 };
}

function rampAt(id: string, kind: 'ramp-left' | 'ramp-right' | 'bend-left' | 'bend-right', { at, yaw }: Landing, mode: MapFile['mode'], grid: number): MapPart {
  // A bend goes around the side that nobody rides.
  const face = kind === 'ramp-left' || kind === 'bend-right' ? 'left' : 'right';
  const turn = kind === 'bend-left' ? BEND_TURN : kind === 'bend-right' ? -BEND_TURN : null;
  return {
    id,
    type: 'ramp',
    at: [snap(at[0], grid), snap(at[1], Math.min(grid, 1)), snap(at[2], grid)],
    yaw: quarterYaw(yaw),
    face,
    ...NEW_SIZES[mode].ramp,
    ...(turn === null ? {} : { turn }),
  };
}

function hullPoints({ min, max }: Box): Point[] {
  const inset = (axis: 0 | 2): number => Math.round((max[axis] - min[axis]) * HULL_TAPER);
  const [x, z] = [inset(0), inset(2)];
  return [
    [min[0], min[1], min[2]], [max[0], min[1], min[2]], [max[0], min[1], max[2]], [min[0], min[1], max[2]],
    [min[0] + x, max[1], min[2] + z], [max[0] - x, max[1], min[2] + z], [max[0] - x, max[1], max[2] - z], [min[0] + x, max[1], max[2] - z],
  ];
}

/** Covers the top of the block it lands on, where that has a usual size. */
function zoneBox(landing: Landing, grid: number): Box {
  const { top } = landing;
  const fits = (axis: 0 | 2): boolean =>
    top !== undefined && top.max[axis] - top.min[axis] >= ZONE_FIT.least && top.max[axis] - top.min[axis] <= ZONE_FIT.most;
  if (top === undefined || !fits(0) || !fits(2)) return boxAt(landing, ZONE_SIZE, grid);
  const floor = top.max[1];
  return { min: [top.min[0], floor, top.min[2]], max: [top.max[0], plus(floor, ZONE_SIZE[1]), top.max[2]] };
}

function newPart(kind: Exclude<NewKind, 'start' | 'stage' | 'finish' | 'reset' | 'floor-sign' | 'wall-sign'>, landing: Landing, mode: MapFile['mode'], grid: number, ids: IdSource): MapPart {
  const sizes = NEW_SIZES[mode];
  switch (kind) {
    case 'block':
    case 'water':
      return { id: ids.next(kind), type: kind, ...boxAt(landing, sizes[kind], grid) };
    case 'ladder':
      return { id: ids.next(kind), type: kind, ...boxAt(facing(landing), sizes.ladder, Math.min(grid, 8)) };
    case 'wedge':
      return { id: ids.next(kind), type: kind, ...boxAt(landing, sizes.wedge, grid), rise: riseAhead(landing.yaw) };
    case 'stairs':
      return { id: ids.next(kind), type: kind, ...boxAt(landing, sizes.stairs, grid), rise: riseAhead(landing.yaw), steps: STAIR_STEPS };
    case 'window': {
      const [across, up] = sizes.window;
      const hole = {
        min: [across * HOLE_RIM.side, up * HOLE_RIM.low],
        max: [across * (1 - HOLE_RIM.side), up * (1 - HOLE_RIM.high)],
      } as const;
      return { id: ids.next(kind), type: kind, ...boxAt(landing, sizes.window, grid), hole };
    }
    case 'column': {
      const { radius, height } = sizes.column;
      const { min } = boxAt(landing, [radius * 2, height, radius * 2], grid);
      return { id: ids.next(kind), type: kind, at: [min[0] + radius, min[1], min[2] + radius], radius, height, sides: COLUMN_SIDES };
    }
    case 'hull':
      return { id: ids.next('shape'), type: kind, points: hullPoints(boxAt(landing, sizes.hull, grid)) };
    case 'platform': {
      const { size, travel } = sizes.platform;
      return { id: ids.next(kind), type: kind, ...boxAt(landing, size, grid), travel: tidyPoint(scale(aheadOf(landing.yaw), travel)), ...PLATFORM_TIME };
    }
    case 'booster': {
      const { size, speed, pitch } = sizes.booster;
      // The box turns with its yaw, so its corners are those of one that looks north.
      const box = boxAt({ ...landing, yaw: 0 }, size, grid);
      const booster: PartOf<'booster'> = { id: ids.next(kind), type: kind, ...box, ...(pitch === 0 ? {} : { pitch }), speed };
      return withYaw(booster, quarterYaw(landing.yaw));
    }
    default:
      return rampAt(ids.next('ramp'), kind, landing, mode, grid);
  }
}

function newZone(type: 'start' | 'stage' | 'finish' | 'reset', landing: Landing, map: MapFile, grid: number, ids: IdSource): MapZone {
  if (type === 'reset') return { id: ids.next(type), type, ...boxAt(landing, NEW_SIZES[map.mode].reset, grid) };
  const box = zoneBox(landing, grid);
  if (type !== 'stage') return { id: ids.keep(type), type, ...box };
  // The number it has in the lists, as long as nobody changes the order.
  return { id: ids.keep(`${type}-${stagesOf(map).length + FIRST_STAGE}`), type, ...box, spawn: spawnFor(map, box) };
}

function newSign(on: 'floor' | 'wall', landing: Landing, grid: number, ids: IdSource): MapSign {
  const { at, normal } = landing;
  const { yaw } = on === 'wall' ? facing(landing) : landing;
  const flush = mainAxis(normal);
  const place = (axis: Axis): number => (axis === flush ? at[axis] : snap(at[axis], Math.min(grid, 8)));
  const turned = quarterYaw(yaw);
  return {
    id: ids.next('sign'),
    text: NEW_TEXT,
    at: tidyPoint([place(0), place(1), place(2)]),
    on,
    ...(turned === 0 ? {} : { yaw: turned }),
  };
}

/** A new part, zone or sign for a map of this mode, on a surface, with an id that is free. */
export function newItem(map: MapFile, kind: NewKind, landing: Landing, grid: number): Items {
  const ids = new IdSource(map);
  switch (kind) {
    case 'start':
    case 'stage':
    case 'finish':
    case 'reset':
      return { ...NO_ITEMS, zones: [newZone(kind, landing, map, grid, ids)] };
    case 'floor-sign':
    case 'wall-sign':
      return { ...NO_ITEMS, signs: [newSign(kind === 'floor-sign' ? 'floor' : 'wall', landing, grid, ids)] };
    default:
      return { ...NO_ITEMS, parts: [newPart(kind, landing, map.mode, grid, ids)] };
  }
}

/** The same for a click in the palette, where nobody pointed at a place: a part goes far enough ahead to leave the spawn and the start free. */
export function newItemAhead(map: MapFile, kind: NewKind, landing: Landing, grid: number): Items {
  const [x, y, z] = map.spawn.at;
  const spawn: Box = { min: [x - HULL_HALF_WIDTH, y, z - HULL_HALF_WIDTH], max: [x + HULL_HALF_WIDTH, y + HULL_STAND_HEIGHT, z + HULL_HALF_WIDTH] };
  const [right, , back] = aheadOf(landing.yaw);
  const free: readonly Box[] = [spawn, ...map.zones.filter(({ type }) => type === 'start')];
  const isInTheWay = ({ parts }: Items): boolean =>
    parts.map((part) => laidPart(part).bounds).some(({ min, max }) => free.some((box) => ([0, 1, 2] as const).every((axis) => min[axis] < box.max[axis] && max[axis] > box.min[axis])));
  const first = newItem(map, kind, landing, grid);
  let item = first;
  const { top: _, ...rest } = landing;
  for (let step = 1; isInTheWay(item) && step <= AHEAD.most; step++) {
    const by = step * AHEAD.step;
    item = newItem(map, kind, { ...rest, at: [landing.at[0] + right * by, landing.at[1], landing.at[2] + back * by] }, grid);
  }
  return isInTheWay(item) ? first : item;
}

/** The way someone looks, as a direction on the ground. */
export function aheadOf(yaw: number): Point {
  return turnerOf(quarterYaw(yaw))([0, 0, -1]);
}
