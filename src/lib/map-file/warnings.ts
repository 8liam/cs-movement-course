import { HULL_HALF_WIDTH, STANDABLE_NORMAL, bodyOf, vec3 } from '@unsurf/cs-movement';
import type { Brush, PlayerBody, Vec3, World } from '@unsurf/cs-movement';
import type { Box, Convex, Point } from '../geometry/geometry.types';
import type { BuiltRoom } from '../map/map.types';
import { MoverWorld } from '../movers/mover-world';
import { rampTurn } from '../room/ramp';
import type { BuiltVolume } from '../room/room.types';
import { perSecond, tickRateOf } from '../room/tick-rate';
import { SPAWN_LIFT } from '../sandbox/sandbox.config';
import { WARNING_LIMITS } from './map-file.config';
import type { MapFile, MapPart, MapSpawn, MapZone, Problem } from './map-file.types';
import { boosterTrouble, isInWayOf, platformTroubles } from './mover-warnings';
import { problemAt } from './problems';
import { WARNING_TEXT } from './problems.config';
import { subjectOf } from './subject';

function bendsWrong(part: MapPart): boolean {
  if (part.type !== 'ramp') return false;
  const turn = rampTurn(part);
  return part.face === 'left' ? turn > 0 : turn < 0;
}

/** Neither ground nor ramp: a player may stand on it or slide off, depending on the last digit. */
function isDoubtful({ faces }: Convex): boolean {
  const { from, to } = WARNING_LIMITS.steepness;
  return faces.some(({ normal: [x, y, z] }) => {
    if (y <= 0) return false;
    const steepness = Math.sqrt(x * x + z * z) / y;
    return steepness > from && steepness < to;
  });
}

/** Counts the positions that are tried in a map. A stranger decides how many zones there are and how full they are. */
class Lookout {
  /** Zones and spawns for which there were none left. */
  missed = 0;
  /** Of the players of the map. */
  readonly body: PlayerBody;
  private left: number = WARNING_LIMITS.positions;
  private readonly world: World;

  constructor({ world, definition: { settings } }: BuiltRoom) {
    this.world = world;
    this.body = bodyOf(settings);
  }

  /** Asked before each look, with all the positions it may need. */
  canTry(positions: number): boolean {
    if (positions <= Math.min(this.left, WARNING_LIMITS.zoneSpots)) return true;
    this.missed++;
    return false;
  }

  isFree(feet: Vec3, maxs: Vec3): boolean {
    this.left--;
    return this.world.isPositionFree(feet, this.body.mins, maxs);
  }
}

/** What is wrong with a spawn, or null. `world` has the platforms in it that are always there when a player comes. */
function spawnTrouble(world: World, lookout: Lookout, { at: [x, y, z] }: MapSpawn, fallsBelow: number): string | null {
  const feet = vec3(x, y + SPAWN_LIFT, z);
  const { mins, standMaxs } = lookout.body;
  if (y < fallsBelow) return WARNING_TEXT.spawnTooLow;
  if (!lookout.canTry(1)) return null;
  if (!lookout.isFree(feet, standMaxs)) return WARNING_TEXT.spawnBlocked;
  if (world.isPointInWater(feet)) return null;
  const { fraction, normal } = world.trace(feet, vec3(x, y - WARNING_LIMITS.drop, z), mins, standMaxs);
  return fraction < 1 && normal !== null && normal.y >= STANDABLE_NORMAL ? null : WARNING_TEXT.spawnInAir;
}

function* spread(low: number, high: number): Generator<number> {
  const { zoneGrid } = WARNING_LIMITS;
  for (let index = 0; index < zoneGrid; index++) yield low + ((high - low) * (index + 0.5)) / zoneGrid;
}

/**
 * Is there no room for a ducked player anywhere in a zone? A player who fits somewhere also fits pushed
 * toward the low end of each axis, up to a solid or the end of the zone, so those spots are enough to try.
 * False as well when they are too many to look at.
 */
function isBlocked(world: World, lookout: Lookout, { min, max }: Box, fallsBelow: number): boolean {
  const { gap, zoneGrid } = WARNING_LIMITS;
  const { duckHeight, duckMaxs } = lookout.body;
  const low: Point = [min[0] - HULL_HALF_WIDTH + gap, Math.max(min[1] - duckHeight + gap, fallsBelow), min[2] - HULL_HALF_WIDTH + gap];
  const high: Point = [max[0] + HULL_HALF_WIDTH - gap, max[1] - gap, max[2] + HULL_HALF_WIDTH - gap];
  if (low[1] > high[1]) return true;
  if (!lookout.canTry(zoneGrid ** 3)) return false;
  const isFree = (x: number, y: number, z: number): boolean => lookout.isFree(vec3(x, y, z), duckMaxs);
  for (const y of spread(low[1], high[1])) {
    for (const x of spread(low[0], high[0])) for (const z of spread(low[2], high[2])) if (isFree(x, y, z)) return false;
  }
  const near = [...world.solids, ...world.ladders].filter(
    (brush: Brush) =>
      brush.max.x > low[0] - HULL_HALF_WIDTH && brush.min.x < high[0] + HULL_HALF_WIDTH &&
      brush.max.y > low[1] && brush.min.y < high[1] + duckHeight &&
      brush.max.z > low[2] - HULL_HALF_WIDTH && brush.min.z < high[2] + HULL_HALF_WIDTH,
  );
  const spots = (axis: 0 | 1 | 2, edgeOf: (brush: Brush) => number, reach: number): number[] => {
    const edges = near.map((brush) => edgeOf(brush) + reach + gap).filter((value) => value > low[axis] && value < high[axis]);
    return [...new Set([low[axis], ...edges])];
  };
  const [xs, ys, zs] = [
    spots(0, ({ max: { x } }) => x, HULL_HALF_WIDTH),
    spots(1, ({ max: { y } }) => y, 0),
    spots(2, ({ max: { z } }) => z, HULL_HALF_WIDTH),
  ];
  if (!lookout.canTry(xs.length * ys.length * zs.length)) return false;
  return !ys.some((y) => xs.some((x) => zs.some((z) => isFree(x, y, z))));
}

/**
 * The heights at which a player has fallen, at the times at which a zone does something. A stage counts right
 * after the one before it, a finish after the last, and the others always.
 */
function fallBefore({ definition: { killY, lowest = killY }, stages }: BuiltRoom, zone: MapZone, stage: number): number {
  const falls = stages.length === 0 ? [killY] : [lowest, ...stages.map((each) => each.lowest)];
  if (zone.type === 'stage') return falls[stage] ?? killY;
  if (zone.type === 'finish') return falls.at(-1) ?? killY;
  return Math.min(killY, ...falls);
}

function boundsText({ brush: { min, max } }: Convex): string {
  return [min.x, min.y, min.z, max.x, max.y, max.z].join(' ');
}

/** A convex solid is its corners. */
function cornersText({ faces }: Convex): string {
  return [...new Set(faces.flatMap(({ points }) => points.map((point) => point.join(' '))))].toSorted().join(' ');
}

function partText(pieces: readonly Convex[], toText: (piece: Convex) => string): string {
  return pieces.map(toText).toSorted().join('|');
}

function groupBy<Item>(items: Iterable<Item>, keyOf: (item: Item) => string): Item[][] {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return [...groups.values()];
}

/** Groups of parts that take up exactly the same space. Most parts differ in their bounds, which is quick to tell. */
function samePlaces({ solids, ladders, water, platforms, boosters }: BuiltRoom): string[][] {
  const pieces = new Map<string, BuiltVolume[]>();
  for (const piece of [...solids, ...ladders, ...water, ...platforms, ...boosters]) {
    const { partId = '' } = piece;
    const known = pieces.get(partId);
    if (known === undefined) pieces.set(partId, [piece]);
    else known.push(piece);
  }
  // Two of these in one place are fine when they do not do the same.
  const movers = new Map([
    ...platforms.map(({ partId = '', travel, seconds, wait, offset }) => [partId, [...travel, seconds, wait, offset].join(' ')] as const),
    ...boosters.map(({ partId = '', push, speed }) => [partId, [...push, speed].join(' ')] as const),
  ]);
  return groupBy(pieces, ([id, own]) => `${movers.get(id) ?? ''} ${partText(own, boundsText)}`)
    .flatMap((group) => (group.length < 2 ? [] : groupBy(group, ([, own]) => partText(own, cornersText))))
    .filter((group) => group.length > 1)
    .map((group) => group.map(([partId]) => partId));
}

/** Every run begins with the platforms in the same place. A fall in a stage may come at any time. */
function worldAtSpawn({ definition, world, platforms }: BuiltRoom): World {
  if (platforms.length === 0) return world;
  const moving = new MoverWorld(world, platforms);
  moving.place(0, perSecond(tickRateOf(definition)));
  return moving;
}

/** What is worth a look in a map that can be played. `room` is that map, laid out. */
export function warningsOf(map: MapFile, room: BuiltRoom): Problem[] {
  const warnings: Problem[] = [];
  const warn = (path: readonly PropertyKey[], text: string): void => {
    warnings.push(problemAt(map, path, () => text));
  };
  const { killY, lowest = killY } = room.definition;
  const lookout = new Lookout(room);
  const checkSpawn = (path: readonly PropertyKey[], world: World, spawn: MapSpawn, fallsBelow: number): void => {
    const text = spawnTrouble(world, lookout, spawn, fallsBelow) ?? (isInWayOf(room, spawn.at) ? WARNING_TEXT.platformInWay : null);
    if (text !== null) warn(path, text);
  };

  checkSpawn(['spawn'], worldAtSpawn(room), map.spawn, room.stages.length > 0 ? Math.max(killY, lowest) : killY);
  const doubtful = new Set(room.solids.filter(isDoubtful).map(({ partId }) => partId));
  const copies = new Map(samePlaces(room).flatMap(([first = '', ...others]) => others.map((id) => [id, first] as const)));
  const lowestFall = Math.min(killY, lowest, ...room.stages.map((each) => each.lowest));
  const [platforms, boosters] = [new Map(room.platforms.map((platform) => [platform.partId, platform])), new Map(room.boosters.map((booster) => [booster.partId, booster]))];
  for (const [index, part] of map.parts.entries()) {
    const [platform, booster] = [platforms.get(part.id), boosters.get(part.id)];
    if (platform !== undefined) for (const text of platformTroubles(room, platform)) warn(['parts', index], text);
    const trouble = booster && boosterTrouble(room, booster, (box) => isBlocked(room.world, lookout, box, lowestFall));
    if (typeof trouble === 'string') warn(['parts', index], trouble);
    if (bendsWrong(part)) warn(['parts', index, 'turn'], WARNING_TEXT.bend(part.type === 'ramp' ? part.face : ''));
    if (doubtful.has(part.id)) warn(['parts', index], WARNING_TEXT.steepness);
    const first = copies.get(part.id);
    if (first === undefined) continue;
    const other = map.parts.findIndex(({ id }) => id === first);
    warn(['parts', index], WARNING_TEXT.samePlace(subjectOf('parts', other, map.parts[other])));
  }
  let stage = 0;
  for (const [index, zone] of map.zones.entries()) {
    if (isBlocked(room.world, lookout, zone, fallBefore(room, zone, stage))) warn(['zones', index], WARNING_TEXT.zoneBlocked);
    if (zone.type !== 'stage') continue;
    stage++;
    checkSpawn(['zones', index, 'spawn'], room.world, zone.spawn, zone.fallsBelow ?? killY);
  }
  if (lookout.missed > 0) warnings.push({ path: 'zones', message: WARNING_TEXT.unchecked(lookout.missed) });
  if (!map.zones.some(({ type }) => type === 'start')) warnings.push({ path: 'zones', message: WARNING_TEXT.noStart });
  if (!map.zones.some(({ type }) => type === 'finish')) warnings.push({ path: 'zones', message: WARNING_TEXT.noFinish });
  return warnings;
}
