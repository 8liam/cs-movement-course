import { cos, sin } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import type { Box, Convex, Point } from '../geometry/geometry.types';
import { turnPoint } from '../geometry/turn';
import { cross, dot, subtract } from '../geometry/vector';
import { mapWith } from '../testing/map-files';
import { layMap, partBounds } from './lay-map';
import { countSolids, layPart, pushOf, rampRidge } from './lay-part';
import type { MapPart, RampPart, Rise } from './map-file.types';

const BOX = { min: [0, 0, 0], max: [100, 50, 200] } as const;
const RAMP: RampPart = { id: 'part', type: 'ramp', at: [10, 20, 30], yaw: 0, face: 'right', length: 1000, fall: 0.2, width: 200, steepness: 1.25 };

/** From the pyramids between the origin and each side. */
function volumeOf({ faces }: Convex): number {
  let six = 0;
  for (const { points } of faces) {
    const [a] = points;
    for (const [index, b] of points.entries()) {
      const c = points[index + 1];
      if (a !== undefined && c !== undefined) six += dot(a, cross(b, c));
    }
  }
  return six / 6;
}

function solidsOf(part: MapPart): readonly Convex[] {
  const { solids, ladders, water, platforms, boosters } = layPart(part);
  return [...solids, ...ladders, ...water, ...platforms, ...boosters];
}

function volume(part: MapPart): number {
  return solidsOf(part).reduce((sum, solid) => sum + volumeOf(solid), 0);
}

function boundsOf(part: MapPart): Box {
  const bounds = partBounds(layPart(part));
  if (bounds === null) throw new Error('Nothing was laid out.');
  return bounds;
}

function expectBox({ min, max }: Box, wanted: Box): void {
  for (const axis of [0, 1, 2] as const) {
    expect(min[axis]).toBeCloseTo(wanted.min[axis], 6);
    expect(max[axis]).toBeCloseTo(wanted.max[axis], 6);
  }
}

/** Is this spot inside, by the planes the physics uses? */
function holds(part: MapPart, [x, y, z]: Point): boolean {
  return solidsOf(part).some(({ brush }) => brush.planes.every(({ normal, dist }) => normal.x * x + normal.y * y + normal.z * z < dist));
}

/** Those of the part that is tested, out of a whole map. */
function ofPart<Piece extends { readonly partId?: string }>(pieces: readonly Piece[]): Piece[] {
  return pieces.filter(({ partId }) => partId === 'part');
}

const cornersOf = (part: MapPart): Point[] => layPart(part).solids.flatMap(({ faces }) => faces.flatMap(({ points }) => points));

const COLUMN_AREA = (6 / 2) * 32 * 32 * sin(Math.PI / 3);
const PARTS: readonly (readonly [name: string, part: MapPart, volume: number, bounds: Box, solids: number])[] = [
  ['block', { id: 'part', type: 'block', ...BOX }, 1_000_000, BOX, 1],
  ['wedge', { id: 'part', type: 'wedge', ...BOX, rise: 'north' }, 500_000, BOX, 1],
  ['wedge with a low side', { id: 'part', type: 'wedge', ...BOX, rise: 'east', low: 25 }, 750_000, BOX, 1],
  ['hull', { id: 'part', type: 'hull', points: [[0, 0, 0], [60, 0, 0], [0, 60, 0], [0, 0, 60]] }, 36_000, { min: [0, 0, 0], max: [60, 60, 60] }, 1],
  ['column', { id: 'part', type: 'column', at: [0, 10, 0], radius: 32, height: 100, sides: 6 }, COLUMN_AREA * 100, { min: [-32, 10, -32 * cos(Math.PI / 6)], max: [32, 110, 32 * cos(Math.PI / 6)] }, 1],
  ['stairs', { id: 'part', type: 'stairs', ...BOX, rise: 'south', steps: 4 }, 1_000_000 * (10 / 16), BOX, 4],
  ['window', { id: 'part', type: 'window', min: [0, 0, 0], max: [100, 80, 10], hole: { min: [20, 10], max: [60, 50] } }, 80_000 - 16_000, { min: [0, 0, 0], max: [100, 80, 10] }, 4],
  ['window without a sill', { id: 'part', type: 'window', min: [0, 0, 0], max: [10, 80, 100], hole: { min: [20, 0], max: [60, 50] } }, 80_000 - 20_000, { min: [0, 0, 0], max: [10, 80, 100] }, 3],
  ['ladder', { id: 'part', type: 'ladder', ...BOX }, 1_000_000, BOX, 0],
  ['water', { id: 'part', type: 'water', ...BOX }, 1_000_000, BOX, 0],
  ['booster', { id: 'part', type: 'booster', ...BOX, speed: 500 }, 1_000_000, BOX, 0],
  // It is a solid as well, and its bounds hold all of its way. This one goes nowhere.
  ['platform', { id: 'part', type: 'platform', ...BOX, travel: [0, 0, 0], seconds: 1 }, 1_000_000, BOX, 1],
  // A triangle 240 wide and 250 high, the same all along.
  ['ramp', RAMP, 0.5 * 240 * 250 * 1000, { min: [-30, -430, -970], max: [210, 20, 30] }, 1],
];

describe.each(PARTS)('a %s', (_name, part, size, bounds, solids) => {
  it('fills the space it says', () => {
    expect(volume(part)).toBeCloseTo(size, 3);
    expectBox(boundsOf(part), bounds);
  });

  it('is made of as many solids as were counted', () => {
    const laid = layPart(part);
    expect(laid.solids.length + laid.platforms.length).toBe(solids);
    expect(countSolids(part)).toBe(solids);
  });

  it('keeps its size when it is turned, and swaps its sides at 90 degrees', () => {
    for (const yaw of [17, 90, -90, 400]) expect(volume({ ...part, yaw })).toBeCloseTo(size, 3);
    if (part.type === 'ramp' || part.type === 'column') return;
    const [x, z] = [(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[2] + bounds.max[2]) / 2];
    const [across, along] = [(bounds.max[0] - bounds.min[0]) / 2, (bounds.max[2] - bounds.min[2]) / 2];
    // Exactly, so that a turned wall still meets the floor beside it.
    expect(boundsOf({ ...part, yaw: 90 })).toEqual({ min: [x - along, bounds.min[1], z - across], max: [x + along, bounds.max[1], z + across] });
  });

  it('is told which part it came from, and is the same in a map', () => {
    const laid = layPart(part);
    for (const { partId } of [...laid.solids, ...laid.ladders, ...laid.water, ...laid.platforms, ...laid.boosters]) expect(partId).toBe('part');
    const room = layMap(mapWith({ parts: [part] }));
    const { solids: others, ladders, water, platforms, boosters } = room;
    expect({ solids: ofPart(others), ladders: ofPart(ladders), water: ofPart(water), platforms: ofPart(platforms), boosters: ofPart(boosters) }).toEqual(laid);
  });
});

describe('which way things go', () => {
  const HIGH: Readonly<Record<Rise, Point>> = { north: [50, 40, 10], south: [50, 40, 190], west: [5, 40, 100], east: [95, 40, 100] };
  const RISES = ['north', 'south', 'west', 'east'] as const;

  it.each(RISES)('a wedge and stairs that rise to the %s are high there and nowhere else', (rise) => {
    for (const part of [{ id: 'part', type: 'wedge', ...BOX, rise }, { id: 'part', type: 'stairs', ...BOX, rise, steps: 8 }] as const) {
      expect(RISES.filter((side) => holds(part, HIGH[side]))).toEqual([rise]);
    }
  });

  it('a yaw turns to the left, around the middle', () => {
    const wedge = { id: 'part', type: 'wedge', min: [0, 0, 0], max: [100, 50, 100], rise: 'north' } as const;
    expect(holds({ ...wedge, yaw: 90 }, [5, 40, 50])).toBe(true);
    expect(holds({ ...wedge, yaw: -90 }, [95, 40, 50])).toBe(true);
  });

  it('a hole is measured from the lower left', () => {
    const window = { id: 'part', type: 'window', min: [0, 0, 0], max: [100, 80, 10], hole: { min: [20, 10], max: [60, 50] } } as const;
    expect(holds(window, [40, 30, 5])).toBe(false);
    for (const spot of [[10, 30, 5], [70, 30, 5], [40, 5, 5], [40, 60, 5]] as const) expect(holds(window, spot)).toBe(true);
  });

  it('a flat side of a column looks along its yaw', () => {
    const column = { id: 'part', type: 'column', at: [0, 0, 0], radius: 32, height: 10, sides: 6 } as const;
    expect(holds(column, [0, 5, -30])).toBe(false);
    expect(holds({ ...column, yaw: 30 }, [0, 5, -30])).toBe(true);
  });
});

describe('platforms and boosters', () => {
  it('reach as far as the way of a platform goes, which no yaw turns', () => {
    const lift = { id: 'part', type: 'platform', ...BOX, travel: [-300, 40, 0], seconds: 2 } as const;
    expect(boundsOf(lift)).toEqual({ min: [-300, 0, 0], max: [100, 90, 200] });
    expect(boundsOf({ ...lift, yaw: 180 })).toEqual({ min: [-300, 0, 0], max: [100, 90, 200] });
  });

  it('push the way they look: ahead at first, then to the left and up', () => {
    const pushes = [{}, { yaw: 90 }, { yaw: 180 }, { pitch: 90 }, { yaw: 90, pitch: -90 }, { pitch: 30 }].map(pushOf);
    const wanted: readonly Point[] = [[0, 0, -1], [-1, 0, 0], [0, 0, 1], [0, 1, 0], [0, -1, 0], [0, 0.5, -Math.sqrt(0.75)]];
    for (const [index, push] of pushes.entries()) for (const axis of [0, 1, 2] as const) expect(push[axis]).toBeCloseTo(wanted[index]?.[axis] ?? NaN, 12);
  });
});

describe('ramps', () => {
  it('have their face on the side that is said, along their yaw', () => {
    // At z -400 the ridge is at y -66, so 100 to its side the face is at -191 and the foot at -316.
    expect(holds(RAMP, [110, -200, -400])).toBe(true);
    expect(holds(RAMP, [110, -180, -400])).toBe(false);
    expect(holds(RAMP, [-90, -200, -400])).toBe(false);
    expect(holds({ ...RAMP, face: 'left' }, [-90, -200, -400])).toBe(true);
    expect(holds({ ...RAMP, yaw: 90 }, [-420, -200, -70])).toBe(true);
  });

  it('give their ridge, which bends to the left and sinks', () => {
    const quarter: RampPart = { ...RAMP, turn: 90 };
    const ridge = rampRidge(quarter);
    const radius = 1000 / (Math.PI / 2);
    expect(ridge[0]).toEqual([10, 20, 30]);
    const end = ridge.at(-1) ?? [0, 0, 0];
    expect(end[0]).toBeCloseTo(10 - radius, 6);
    expect(end[1]).toBeCloseTo(20 - 200, 6);
    expect(end[2]).toBeCloseTo(30 - radius, 6);
    expect(ridge.length).toBe(countSolids(quarter) + 1);
    expect(rampRidge(RAMP).length).toBe(2);
  });

  it('are exact at quarter turns, like other parts', () => {
    const ramp: RampPart = { ...RAMP, at: [0, 0, 0], length: 1024, fall: 0.25 };
    for (const turns of [1, 2, 3] as const) {
      const wanted = cornersOf(ramp).map((point) => turnPoint(point, turns).join(' '));
      expect(new Set(cornersOf({ ...ramp, yaw: turns * 90 }).map((point) => point.join(' ')))).toEqual(new Set(wanted));
    }
  });

  it('go through every point of their ridge', () => {
    const bend: RampPart = { ...RAMP, turn: -60, fallAtEnd: -0.1 };
    const corners = layPart(bend).solids.flatMap(({ faces }) => faces.flatMap(({ points }) => points));
    for (const point of rampRidge(bend)) {
      expect(corners.some((corner) => subtract(corner, point).every((value) => Math.abs(value) < 1e-9))).toBe(true);
    }
  });
});
