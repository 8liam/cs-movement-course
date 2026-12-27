import { traceBox, vec3 } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { layRamp, rampPieces } from '../room/ramp';
import { SURF } from '../testing/fixtures';
import { boxCorners, convexFromPoints } from './convex';
import type { Face } from './geometry.types';

/** How many faces meet at each edge. Two everywhere means that there is no hole. */
function facesPerEdge(faces: readonly Face[]): number[] {
  const met = new Map<string, number>();
  for (const { points } of faces) {
    for (const [i, start] of points.entries()) {
      const end = points[(i + 1) % points.length] ?? start;
      const edge = [start.join(), end.join()].toSorted().join(' to ');
      met.set(edge, (met.get(edge) ?? 0) + 1);
    }
  }
  return [...met.values()];
}

describe('convexFromPoints', () => {
  it('closes a box', () => {
    const { faces } = convexFromPoints(boxCorners({ min: [0, 0, 0], max: [8, 16, 32] }));
    expect(faces).toHaveLength(6);
    expect(new Set(facesPerEdge(faces))).toEqual(new Set([2]));
  });

  it('closes the twisted pieces of a bend', () => {
    const open = SURF.stages.flatMap(({ ramps }) => ramps).flatMap(rampPieces).filter(({ points }) =>
      facesPerEdge(convexFromPoints(points).faces).some((count) => count !== 2),
    );
    expect(open).toEqual([]);
  });

  it('lets a box slide on past the seams of a bend', () => {
    const steepness = 1.25;
    const { ramp } = layRamp({ at: [0, 0, 0], yaw: 0 }, { face: 'left', length: 10_000, fall: 0.04, turn: -360, width: 400, back: 400, steepness });
    const brushes = rampPieces(ramp).map(({ points }) => convexFromPoints(points).brush);
    const half = 16;
    // The pieces are a little twisted, so this is just clear of them.
    const clearance = 0.6;
    const blocked = brushes.filter((_, index) => {
      const [from, to] = [ramp.ridge[index], ramp.ridge[index + 1]];
      const next = brushes[index + 1];
      if (from === undefined || to === undefined || next === undefined) return false;
      const size = Math.hypot(to[0] - from[0], to[2] - from[2]);
      const [alongX, alongZ] = [(to[0] - from[0]) / size, (to[2] - from[2]) / size];
      // Out from the ridge, with the corner of the box that is nearest to the face just off it.
      const [outX, outZ] = [alongZ, -alongX];
      const lift = half * steepness * (Math.abs(outX) + Math.abs(outZ)) + clearance;
      const at = (way: number): ReturnType<typeof vec3> =>
        vec3(from[0] + alongX * way + outX * 200, from[1] - 200 * steepness - ((from[1] - to[1]) * way) / size + lift, from[2] + alongZ * way + outZ * 200);
      return traceBox(at(0), at(size), vec3(-half, 0, -half), vec3(half, 72, half), [next]).fraction < 1;
    });
    expect(blocked).toEqual([]);
  });
});
