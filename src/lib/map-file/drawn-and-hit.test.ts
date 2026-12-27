import { World, vec3 } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import type { Convex, Point } from '../geometry/geometry.types';
import { dot, subtract } from '../geometry/vector';
import { drawnOf, firstHit, gapTo } from '../testing/drawn';
import type { Drawn } from '../testing/drawn';
import { seededRandom } from '../testing/fuzz';
import { layPart } from './lay-part';
import type { MapPart } from './map-file.types';

const YAWS = [0, 1e-9, 1e-5, 0.001, 0.0026, 0.003, 0.02, 0.5, -0.5, 0.8, 1, 17, 45, 89.5, 90, 179.999, 270.25];
const PARTS: readonly (readonly [name: string, part: MapPart])[] = [
  ['block', { id: 'it', type: 'block', min: [-64, 0, -64], max: [64, 128, 64] }],
  ['long, flat block', { id: 'it', type: 'block', min: [-9000, 0, -20], max: [9000, 1, 20] }],
  ['wedge', { id: 'it', type: 'wedge', min: [-64, 0, -200], max: [64, 90, 200], rise: 'west' }],
  ['wedge that is nearly a block', { id: 'it', type: 'wedge', min: [-300, 0, -200], max: [300, 90, 200], rise: 'north', low: 88 }],
  ['column with 4 sides', { id: 'it', type: 'column', at: [5, 0, 7], radius: 90, height: 100, sides: 4 }],
  ['column with 7 sides', { id: 'it', type: 'column', at: [5, 0, 7], radius: 90, height: 100, sides: 7 }],
  ['hull', { id: 'it', type: 'hull', points: [[0, 0, 0], [160, 5, 0], [10, 0, 140], [150, 2, 150], [40, 90, 40], [110, 99, 90]] }],
  ['hull that is nearly a box', { id: 'it', type: 'hull', points: [[0, 0, 0], [400, 0, 0], [0, 0, 400], [400, 0, 400], [0, 100, 0], [400, 100, 0], [0, 101, 400], [400, 101, 400]] }],
  ['floor as large as a map', { id: 'it', type: 'block', min: [-40_000, -16, -40_000], max: [40_000, 0, 40_000] }],
  ['hull with a corner just out of its top', { id: 'it', type: 'hull', points: [[0, 0, 0], [400, 0, 0], [0, 0, 400], [400, 0, 400], [0, 100, 0], [400, 100, 0], [0, 100, 400], [400, 100.001, 400]] }],
  ['large hull with nearly level sides', { id: 'it', type: 'hull', points: [[-6242, 1947.02, 1774], [-1127, 1946.81, -6391], [-5419, 0.5, -3571], [-6475, 0, -430]] }],
  ['ramp around a tight bend', { id: 'it', type: 'ramp', at: [0, 0, 0], face: 'right', length: 260, fall: 0.3, turn: 180, width: 200, back: 80, steepness: 1.25 }],
  ['stairs', { id: 'it', type: 'stairs', min: [-64, 0, -200], max: [64, 90, 200], rise: 'south', steps: 3 }],
];
/** What the drawing and the physics may differ, in units. A trace stops 1/32 before a face, so this is far less than that. */
const TOLERANCE = 0.0005;
const TRACE_GAP = 0.031_25;
/** A little further along a line, as a part of it. */
const DEEPER = 0.005;
const TRIES = 250;
const [HALF, HEIGHT] = [16, 72];

function worldOf(solid: Convex): World {
  const world = new World();
  world.solids.push(solid.brush);
  return world;
}

/** Spots on the sides of the solid. */
function* spotsOn({ polygons }: Drawn, count: number, random: () => number): Generator<{ readonly at: Point; readonly normal: Point }> {
  for (let index = 0; index < count; index++) {
    const { points, normal } = polygons[index % polygons.length] ?? {};
    if (points === undefined || normal === undefined) continue;
    const weights = points.map(() => random() ** 3 + 1e-9);
    const sum = weights.reduce((total, weight) => total + weight, 0);
    const along = (axis: 0 | 1 | 2): number => points.reduce((total, point, corner) => total + (point[axis] * (weights[corner] ?? 0)) / sum, 0);
    yield { at: [along(0), along(1), along(2)], normal };
  }
}

it('a player next to a long edge that is nearly level is not stopped in the air', () => {
  const points: Point[] = [[0, 0, 0], [5279, 0.2, -8633], [7199, 1000, 6310], [-5599, 1000.03, -3859]];
  const [solid] = layPart({ id: 'it', type: 'hull', points }).solids;
  if (solid === undefined) throw new Error('No solid.');
  const [x, y, z] = [5181.35, -71.8543, -8463.11];
  expect(gapTo(drawnOf(solid), { min: [x - HALF, y, z - HALF], max: [x + HALF, y + HEIGHT, z + HALF] })).toBeGreaterThan(0.04);
  expect(worldOf(solid).isPositionFree(vec3(x, y, z), vec3(-HALF, 0, -HALF), vec3(HALF, HEIGHT, HALF))).toBe(true);
});

describe.each(PARTS)('a %s is hit where it is drawn', (_name, part) => {
  it.each(YAWS)('at a yaw of %d', (yaw) => {
    const random = seededRandom(7);
    const wrong: string[] = [];
    let tried = 0;
    const { solids } = layPart({ ...part, yaw });
    for (const solid of solids) {
      const world = worldOf(solid);
      const drawn = drawnOf(solid);
      for (const { at: [x, y, z], normal } of spotsOn(drawn, Math.ceil(TRIES / solids.length), random)) {
        // A player beside, over or under this spot, just touching it or just not.
        const off = (): number => (random() - 0.5) * 0.4;
        const side = (): number => (random() < 0.5 ? -HALF : HALF);
        const feet: Point = [x + side() + off(), y + (random() < 0.5 ? 0 : -HEIGHT) + off(), z + side() + off()];
        const gap = gapTo(drawn, { min: [feet[0] - HALF, feet[1], feet[2] - HALF], max: [feet[0] + HALF, feet[1] + HEIGHT, feet[2] + HALF] });
        const isFree = world.isPositionFree(vec3(...feet), vec3(-HALF, 0, -HALF), vec3(HALF, HEIGHT, HALF));
        if (Math.abs(gap) > TOLERANCE) {
          tried++;
          if (isFree !== gap > 0) wrong.push(`player at ${feet.join(' ')}: gap ${gap}`);
        }

        // A line at it from outside.
        const from: Point = [x + normal[0] * 50 + (random() - 0.5) * 60, y + normal[1] * 50 + (random() - 0.5) * 60, z + normal[2] * 50 + (random() - 0.5) * 60];
        const to: Point = [2 * x - from[0], 2 * y - from[1], 2 * z - from[2]];
        const hit = firstHit(drawn, from, to);
        if (hit === null || gapTo(drawn, { min: from, max: from }) < 1) continue;
        // One that only cuts an edge off may pass: a trace keeps a little away from every side.
        const way = subtract(to, from);
        const deeper: Point = [hit.at[0] + way[0] * DEEPER, hit.at[1] + way[1] * DEEPER, hit.at[2] + way[2] * DEEPER];
        if (gapTo(drawn, { min: deeper, max: deeper }) > -2 * TRACE_GAP) continue;
        tried++;
        const { endPos } = world.trace(vec3(...from), vec3(...to), vec3(), vec3());
        const left = dot(subtract([endPos.x, endPos.y, endPos.z], hit.at), hit.normal);
        if (left < -TOLERANCE || left > TRACE_GAP + TOLERANCE) wrong.push(`line to ${hit.at.join(' ')}: ends ${left} before it`);
      }
    }
    expect(tried).toBeGreaterThan(TRIES / 2);
    expect(wrong.slice(0, 3)).toEqual([]);
  });
});
