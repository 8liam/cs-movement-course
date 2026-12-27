import { hullProblem } from '../geometry/hull-check';
import type { Point } from '../geometry/geometry.types';
import { LIMITS } from './map-file.config';
import { AXIS_NAMES, CHECK_TEXT, HULL_TEXT } from './problems.config';

/** Takes a complaint: where in the part, and the words for it. */
interface Complaints {
  addIssue(issue: { readonly code: 'custom'; readonly path: (string | number)[]; readonly message: string }): void;
}

interface Corners {
  readonly min: Point;
  readonly max: Point;
}

const AXES = [0, 1, 2] as const;

function complain(to: Complaints, path: (string | number)[], message: string): void {
  to.addIssue({ code: 'custom', path, message });
}

/** Both corners the right way around, with room between them. */
export function checkBox({ min, max }: Corners, to: Complaints): void {
  for (const axis of AXES) {
    if (max[axis] - min[axis] >= LIMITS.leastSize) continue;
    complain(to, ['max', axis], CHECK_TEXT.box(AXIS_NAMES[axis], min[axis], max[axis]));
  }
}

export function checkWedge(wedge: Corners & { readonly low?: number }, to: Complaints): void {
  checkBox(wedge, to);
  const { min, max, low = 0 } = wedge;
  const height = max[1] - min[1];
  if (height > 0 && low > height - LIMITS.leastSize) complain(to, ['low'], CHECK_TEXT.wedge(low, height));
}

/** How long a wall is on its wide side, and how high. */
export function wallSize({ min, max }: Corners): { readonly isAlongX: boolean; readonly size: readonly [across: number, up: number] } {
  const [x, y, z] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return { isAlongX: x >= z, size: [Math.max(x, z), y] };
}

export function checkWindow(
  window: Corners & { readonly hole: { readonly min: readonly [number, number]; readonly max: readonly [number, number] } },
  to: Complaints,
): void {
  checkBox(window, to);
  const { size } = wallSize(window);
  const { min, max } = window.hole;
  for (const axis of [0, 1] as const) {
    const name = CHECK_TEXT.holeAxes[axis];
    if (max[axis] - min[axis] < LIMITS.leastSize) complain(to, ['hole', 'max', axis], CHECK_TEXT.holeSize(name, min[axis], max[axis]));
    else if (min[axis] < 0 || max[axis] > size[axis]) complain(to, ['hole', 'max', axis], CHECK_TEXT.holeOutside(name, min[axis], max[axis], size[axis]));
  }
  const isAllHole = min[0] <= 0 && min[1] <= 0 && max[0] >= size[0] && max[1] >= size[1];
  if (isAllHole) complain(to, ['hole'], CHECK_TEXT.holeOnly);
}

export function checkHull({ points }: { readonly points: readonly Point[] }, to: Complaints): void {
  // The schema has told about too few.
  if (points.length < LIMITS.corners.min) return;
  const problem = hullProblem(points);
  if (problem === null) return;
  switch (problem.kind) {
    case 'same':
      complain(to, ['points', problem.corner], HULL_TEXT.same(problem.corner + 1, problem.other + 1));
      return;
    case 'inside':
      for (const corner of problem.corners) complain(to, ['points', corner], HULL_TEXT.inside(corner + 1));
      return;
    case 'flat':
    case 'thin':
      complain(to, ['points'], HULL_TEXT[problem.kind]);
  }
}
