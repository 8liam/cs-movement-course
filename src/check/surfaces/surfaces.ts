import { HULL_HALF_WIDTH, bodyOf, vec3 } from '@unsurf/cs-movement';
import type { Box, Convex, Point } from '../../lib/geometry/geometry.types';
import { dot } from '../../lib/geometry/vector';
import type { BuiltRoom } from '../../lib/map/map.types';
import { perSecond, tickRateOf } from '../../lib/room/tick-rate';
import { rideable } from '../hand/slope-line';
import type { RiddenSlope } from '../hand/slope-line';
import { DEGREES_TO_RADIANS } from '../hand/steering';
import { feetOn, isOver } from './flat';
import { reversed, ridgesOf } from './ridges';
import { RIDGE, SAME, SPOTS, STANDABLE } from './surfaces.config';
import type { Boost, Face, Flat, Floor, Goal, Ladder, Lift, Pool, Surface, Surfaces, Tile } from './surfaces.types';

type Unnamed<T extends Surface> = Omit<T, 'id' | 'name'>;

/** Is there room for a player with these feet? A crouched one is enough. */
type HasRoom = (feet: Point) => boolean;

function boundsOf(points: readonly Flat[]): { readonly min: Flat; readonly max: Flat } {
  const xs = points.map(([x]) => x);
  const zs = points.map(([, z]) => z);
  return { min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)] };
}

function tilesOf(solids: readonly Convex[]): Tile[] {
  return solids.flatMap(({ faces }) =>
    faces.flatMap(({ normal, points }) => {
      const [first] = points;
      if (first === undefined || normal[1] < STANDABLE) return [];
      return { corners: points.map(([x, , z]): Flat => [x, z]), normal, distance: dot(normal, first) };
    }),
  );
}

function touches(a: Tile, b: Tile): boolean {
  if (dot(a.normal, b.normal) < SAME.normal || Math.abs(a.distance - b.distance) > SAME.height) return false;
  const [one, two] = [boundsOf(a.corners), boundsOf(b.corners)];
  return [0, 1].every((axis) => {
    const at = axis === 0 ? 0 : 1;
    return one.min[at] <= two.max[at] + SAME.touch && two.min[at] <= one.max[at] + SAME.touch;
  });
}

/** Tiles that touch, over any number of steps. */
function grouped(tiles: readonly Tile[]): Tile[][] {
  const left = new Set(tiles);
  const groups: Tile[][] = [];
  for (const tile of tiles) {
    if (!left.delete(tile)) continue;
    const group = [tile];
    for (const member of group) {
      for (const other of left) {
        if (!touches(member, other)) continue;
        left.delete(other);
        group.push(other);
      }
    }
    groups.push(group);
  }
  return groups;
}

function floorOf(tiles: readonly Tile[], hasRoom: HasRoom): Unnamed<Floor> | null {
  const { min, max } = boundsOf(tiles.flatMap(({ corners }) => corners));
  const [wide, deep] = [max[0] - min[0] + 2 * SPOTS.overhang, max[1] - min[1] + 2 * SPOTS.overhang];
  const step = Math.max(SPOTS.step, Math.sqrt((wide * deep) / SPOTS.most));
  // At least three each way, or a narrow beam would only be tried on its edges.
  const [columns, rows] = [Math.max(2, Math.ceil(wide / step)), Math.max(2, Math.ceil(deep / step))];
  const spots: Point[] = [];
  for (let column = 0; column <= columns; column++) {
    for (let row = 0; row <= rows; row++) {
      const x = min[0] - SPOTS.overhang + (wide * column) / columns;
      const z = min[1] - SPOTS.overhang + (deep * row) / rows;
      const tile = tiles.find(({ corners }) => isOver(corners, x, z, SPOTS.overhang + 1));
      if (tile === undefined) continue;
      const spot: Point = [x, feetOn(tile, x, z, HULL_HALF_WIDTH), z];
      if (hasRoom([x, spot[1] + SPOTS.lift, z])) spots.push(spot);
    }
  }
  const middle = middleOf(spots);
  return middle === null ? null : { kind: 'floor', tiles, spots, middle };
}

/** The spot nearest to the average of them, so that it is one of them. */
function middleOf(spots: readonly Point[]): Point | null {
  const sum = spots.reduce(([x, y, z], spot) => [x + spot[0], y + spot[1], z + spot[2]], [0, 0, 0]);
  const [x, y, z] = [sum[0] / spots.length, sum[1] / spots.length, sum[2] / spots.length];
  const away = (spot: Point): number => Math.hypot(spot[0] - x, spot[1] - y, spot[2] - z);
  return spots.reduce<Point | null>((best, spot) => (best === null || away(spot) < away(best) ? spot : best), null);
}

/** Feet of a player on a slope, for a part of its length and a distance from the ridge. */
export function feetOnSlope({ line, steepness, ridge }: RiddenSlope, at: number, width: number): Point {
  const [x, z] = line.spot(at, width);
  const [first, last] = [ridge[0]?.[1] ?? 0, ridge.at(-1)?.[1] ?? 0];
  // The height only tells the turns of a spiral apart.
  const found = line.locate(x, first + (last - first) * at, z).ridge;
  const height = Number.isFinite(found) ? found : first + (last - first) * at;
  const yaw = line.yawAt(at) * DEGREES_TO_RADIANS;
  const fall = (first - last) / line.length;
  // One corner of the hull touches first: the one that is furthest up, across and along.
  const [slantX, slantZ] = [Math.abs(steepness * Math.cos(yaw)) + Math.abs(fall * Math.sin(yaw)), Math.abs(steepness * Math.sin(yaw)) + Math.abs(fall * Math.cos(yaw))];
  return [x, height - width * steepness + HULL_HALF_WIDTH * (slantX + slantZ), z];
}

function facesOf(slope: RiddenSlope, width: number, ways: readonly [number, number], hasRoom: HasRoom): Unnamed<Face>[] {
  const { length } = slope.line;
  const rows = Math.max(1, Math.ceil(width / SPOTS.across));
  const cuts = Math.max(1, Math.round(length / RIDGE.part));
  const columns = Math.max(2, Math.ceil(length / cuts / SPOTS.along));
  return Array.from({ length: cuts }, (_, cut): readonly [number, number] => [cut / cuts, (cut + 1) / cuts]).flatMap((within): Unnamed<Face>[] => {
    const spots = Array.from({ length: (columns + 1) * (rows + 1) }, (_, index) => ({
      at: within[0] + (Math.floor(index / (rows + 1)) / columns) * (within[1] - within[0]),
      width: ((index % (rows + 1)) / rows) * width,
    })).filter((spot) => {
      const [x, y, z] = feetOnSlope(slope, spot.at, spot.width);
      return hasRoom([x, y + SPOTS.lift, z]);
    });
    return spots.length === 0 ? [] : [{ kind: 'slope', ways, width, within, spots, middle: feetOnSlope(slope, (within[0] + within[1]) / 2, width / 2) }];
  });
}

function boxOf({ brush }: Convex): Box {
  const { min, max } = brush;
  return { min: [min.x, min.y, min.z], max: [max.x, max.y, max.z] };
}

const centre = ({ min, max }: Box): Point => [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];

function ladderOf(box: Box, hasRoom: HasRoom): Unnamed<Ladder> {
  const { min, max } = box;
  const [x, , z] = centre(box);
  const { reach, rungs } = SPOTS;
  const sides: readonly Flat[] = [[min[0] - reach, z], [max[0] + reach, z], [x, min[2] - reach], [x, max[2] + reach]];
  const count = Math.max(1, Math.ceil((max[1] - min[1]) / rungs));
  const spots = sides.flatMap(([atX, atZ]) =>
    Array.from({ length: count + 1 }, (_, index): Point => [atX, min[1] + ((max[1] - min[1]) * index) / count, atZ]).filter(hasRoom),
  );
  return { kind: 'ladder', min, max, spots, middle: centre(box) };
}

/** Everything in a room that a player can do something with. Read from its geometry alone. */
export function surfacesOf(room: BuiltRoom): Surfaces {
  const at = vec3();
  const { mins, duckMaxs } = bodyOf(room.definition.settings);
  const hasRoom: HasRoom = ([x, y, z]) => {
    [at.x, at.y, at.z] = [x, y, z];
    return room.world.isPositionFree(at, mins, duckMaxs);
  };
  const ridges = ridgesOf(room.solids);
  const both = ridges.flatMap((slope) => [slope, reversed(slope)]);
  const slopes = rideable(both);
  const faces = ridges.flatMap((_, index) => {
    const slope = slopes[2 * index];
    return slope === undefined ? [] : facesOf(slope, both[2 * index]?.width ?? 0, [2 * index, 2 * index + 1], hasRoom);
  });
  const goals = [
    ...room.stages.map(({ zone: { min, max } }, index): Unnamed<Goal> => ({ kind: 'goal', min, max, stage: index, middle: centre({ min, max }) })),
    ...room.zones.finish.map(({ min, max }): Unnamed<Goal> => ({ kind: 'goal', min, max, stage: room.stages.length, middle: centre({ min, max }) })),
  ];
  const tickRate = perSecond(tickRateOf(room.definition));
  const found: readonly (Unnamed<Floor> | Unnamed<Face> | Unnamed<Ladder> | Unnamed<Pool> | Unnamed<Goal> | Unnamed<Boost> | Unnamed<Lift>)[] = [
    ...grouped(tilesOf(room.solids)).flatMap((tiles) => floorOf(tiles, hasRoom) ?? []),
    ...faces,
    ...room.ladders.map((ladder) => ladderOf(boxOf(ladder), hasRoom)),
    ...room.water.map((water): Unnamed<Pool> => ({ kind: 'water', ...boxOf(water), middle: centre(boxOf(water)) })),
    ...goals,
    ...room.boosters.map((booster): Unnamed<Boost> => ({ kind: 'booster', ...boxOf(booster), push: booster.push, speed: booster.speed, middle: centre(boxOf(booster)) })),
    ...room.platforms.flatMap((way): Unnamed<Lift>[] => {
      // Nobody knows yet when a player gets there, so whether there is room shows when a move is played.
      const top = floorOf(tilesOf([way]), () => true);
      return top === null ? [] : [{ ...top, kind: 'platform', way, tickRate }];
    }),
  ];
  const all = found.map((surface, id): Surface => ({ ...surface, id, name: `${surface.kind} ${surface.middle.map(Math.round).join(' ')}` }));
  return { all, slopes, widths: both.map(({ width }) => width) };
}
