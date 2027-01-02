import type { Brush } from '@unsurf/cs-movement';
import type { Box, Point } from '../geometry/geometry.types';
import { add } from '../geometry/vector';
import { buildRoom } from '../map/map';
import type { BuiltRoom } from '../map/map.types';
import { FREE_MOVEMENT, KSF_MOVEMENT, KSF_TICK_RATE, KZT_MOVEMENT, KZ_MOVEMENT, SKZ_MOVEMENT, STOCK_MOVEMENT, SURF_PRESPEED } from '../room/room.config';
import type { LaidParts, MovementSettings, RoomDefinition, RoomId, TickRate } from '../room/room.types';
import { tickRateOf } from '../room/tick-rate';
import { layPart } from './lay-part';
import { DEFAULTS, EDGE_ROOM, KILL_ROOM, MIST_ROOM } from './map-file.config';
import type { MapFile, Preset } from './map-file.types';

interface PresetPlan {
  readonly settings: MovementSettings;
  readonly prespeed?: number;
  readonly checkpoints?: boolean;
  readonly tickRate?: TickRate;
}

const PRESET_PLANS: Readonly<Record<Preset, PresetPlan>> = {
  bhop: { settings: FREE_MOVEMENT },
  surf: { settings: FREE_MOVEMENT, prespeed: SURF_PRESPEED },
  kz: { settings: KZ_MOVEMENT, checkpoints: true },
  kzt: { settings: KZT_MOVEMENT, checkpoints: true },
  skz: { settings: SKZ_MOVEMENT, checkpoints: true },
  // Vanilla on a KZ server: stock movement, with checkpoints.
  vnl: { settings: STOCK_MOVEMENT, checkpoints: true },
  stock: { settings: STOCK_MOVEMENT },
  ksf: { settings: KSF_MOVEMENT, prespeed: SURF_PRESPEED, tickRate: KSF_TICK_RATE },
};

function planOf({ movement }: Pick<MapFile, 'movement'>): PresetPlan {
  return typeof movement === 'string' ? PRESET_PLANS[movement] : { settings: movement };
}

/** The settings of a player in this map. */
export function movementOf(map: Pick<MapFile, 'movement'>): MovementSettings {
  return planOf(map).settings;
}

/** The rate of a map that names none. */
export function usualTickRate(map: Pick<MapFile, 'movement'>): TickRate {
  return tickRateOf(planOf(map));
}

/** The rate that everybody plays this map at. */
export function mapTickRate(map: Pick<MapFile, 'movement' | 'tickRate'>): TickRate {
  return map.tickRate ?? usualTickRate(map);
}

function combine(pick: (a: number, b: number) => number, a: Point, b: Point): Point {
  return [pick(a[0], b[0]), pick(a[1], b[1]), pick(a[2], b[2])];
}

function grow(box: Box | null, { min, max }: Box): Box {
  if (box === null) return { min, max };
  return { min: combine(Math.min, box.min, min), max: combine(Math.max, box.max, max) };
}

function boxOf({ min, max }: Brush): Box {
  return { min: [min.x, min.y, min.z], max: [max.x, max.y, max.z] };
}

/** The box around parts as they are built, or null for none. */
export function shapeBounds({ solids, ladders, water, platforms, boosters }: LaidParts): Box | null {
  let bounds: Box | null = null;
  for (const { brush } of [...solids, ...ladders, ...water, ...platforms, ...boosters]) bounds = grow(bounds, boxOf(brush));
  return bounds;
}

/** The box around everything a player can touch, or null for a map without parts. A platform counts with all of its way. */
export function partBounds(laid: LaidParts): Box | null {
  const { platforms } = laid;
  let bounds = shapeBounds(laid);
  for (const { brush, travel } of platforms) {
    const { min, max } = boxOf(brush);
    bounds = grow(bounds, { min: add(min, travel), max: add(max, travel) });
  }
  return bounds;
}

/** The parts, zones and spawns. Signs do not count: moving one changes no run. */
function edgeOf(map: MapFile, parts: Box | null): Box {
  const spawns = [map.spawn, ...map.zones.flatMap((zone) => (zone.type === 'stage' ? [zone.spawn] : []))];
  let bounds = parts;
  for (const { at } of spawns) bounds = grow(bounds, { min: at, max: at });
  for (const zone of map.zones) bounds = grow(bounds, zone);
  const { min, max } = bounds ?? { min: map.spawn.at, max: map.spawn.at };
  return {
    min: [min[0] - EDGE_ROOM, min[1] - EDGE_ROOM, min[2] - EDGE_ROOM],
    max: [max[0] + EDGE_ROOM, max[1] + EDGE_ROOM, max[2] + EDGE_ROOM],
  };
}

/** Many parts as one, in their order. */
export function joinParts(laid: readonly LaidParts[]): LaidParts {
  return {
    solids: laid.flatMap(({ solids }) => solids),
    ladders: laid.flatMap(({ ladders }) => ladders),
    water: laid.flatMap(({ water }) => water),
    platforms: laid.flatMap(({ platforms }) => platforms),
    boosters: laid.flatMap(({ boosters }) => boosters),
  };
}

/** The same as `roomOf`, for parts that are laid out already. */
export function roomWith(id: RoomId, map: MapFile, laid: LaidParts): RoomDefinition {
  const { title, mode, spawn, zones, signs } = map;
  const plan = planOf(map);
  const tickRate = map.tickRate ?? plan.tickRate;
  const prespeed = map.prespeed === undefined ? plan.prespeed : (map.prespeed ?? undefined);
  const parts = partBounds(laid);
  const killY = map.killY ?? (parts?.min[1] ?? spawn.at[1]) - KILL_ROOM;
  const has = (type: 'start' | 'finish'): boolean => zones.some((zone) => zone.type === type);
  return {
    id,
    title,
    mode,
    settings: plan.settings,
    ...(tickRate === undefined ? {} : { tickRate }),
    score: has('start') && has('finish') ? 'time' : 'none',
    ...(prespeed === undefined ? {} : { prespeed }),
    checkpoints: map.checkpoints ?? plan.checkpoints ?? false,
    bounds: edgeOf(map, parts),
    killY,
    lowest: map.fallsBelow ?? killY,
    mist: { top: killY + MIST_ROOM.top, bottom: killY + MIST_ROOM.bottom },
    spawn,
    build: (builder) => {
      builder.add(laid);
      for (const zone of zones) {
        if (zone.type !== 'stage') {
          builder.zone(zone.type, zone.min, zone.max);
          continue;
        }
        const { min, max, spawn: back, fallsBelow = killY, isWarp = false } = zone;
        builder.stage({ zone: { min, max }, spawn: back, lowest: fallsBelow, isWarp });
      }
      for (const { on, text, ...options } of signs) {
        if (on === 'floor') builder.floorText(text, options);
        else builder.wallText(text, options);
      }
    },
  };
}

/** A map file as a room of a course. The file has been checked by `readMap`, and `id` is its name without `.json`. */
export function roomOf(id: RoomId, map: MapFile): RoomDefinition {
  return roomWith(id, map, joinParts(map.parts.map(layPart)));
}

/** Everything the game needs to play and draw a map file. */
export function layMap(map: MapFile, id: RoomId = DEFAULTS.id): BuiltRoom {
  return buildRoom(roomOf(id, map));
}
