import type { Point } from '../../lib/geometry/geometry.types';
import { roundOf, shiftAt } from '../../lib/movers/platform-way';
import type { Floor, Lift, Surface, Tile } from './surfaces.types';

/** Parts of its way at which a platform is looked at, to say how far it is. */
const PARTS = [0, 0.5, 1] as const;

const movedBy = ([x, y, z]: Point, [byX, byY, byZ]: Point): Point => [x + byX, y + byY, z + byZ];

/** From where its way begins to where a platform is, so many seconds after the spawn. */
export function shiftOf({ way, tickRate }: Lift, seconds: number): Point {
  return shiftAt(way, Math.round(seconds * tickRate), tickRate);
}

/** The top of a platform at one moment, as if it was a floor. */
export function floorAt(lift: Lift, seconds: number): Pick<Floor, 'tiles' | 'spots' | 'middle'> {
  const shift = shiftOf(lift, seconds);
  const [x, y, z] = shift;
  return {
    middle: movedBy(lift.middle, shift),
    spots: lift.spots.map((spot) => movedBy(spot, shift)),
    tiles: lift.tiles.map(({ corners, normal, distance }): Tile => ({
      corners: corners.map(([atX, atZ]) => [atX + x, atZ + z]),
      normal,
      distance: distance + normal[0] * x + normal[1] * y + normal[2] * z,
    })),
  };
}

/** Spots at both ends of the way and in the middle of it. Whoever waits can meet it anywhere. */
export function spotsAlong({ spots, way: { travel: [x, y, z] } }: Lift): readonly Point[] {
  return PARTS.flatMap((part) => spots.map((spot) => movedBy(spot, [x * part, y * part, z * part])));
}

/** Which part of its round each platform is in. Two moments with the same answer have all of them at about the same place. */
export function phaseOf(surfaces: readonly Surface[], seconds: number, parts: number): readonly number[] {
  return surfaces.flatMap((surface) => {
    if (surface.kind !== 'platform') return [];
    const round = roundOf(surface.way, surface.tickRate);
    return [Math.floor((parts * (Math.round(seconds * surface.tickRate) % round)) / round)];
  });
}
