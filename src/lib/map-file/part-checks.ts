import { hullProblem } from '../geometry/hull-check';
import { MERGE_EPSILON } from '../geometry/geometry.config';
import type { Point } from '../geometry/geometry.types';
import { length } from '../geometry/vector';
import { countPieces, insideReach, isRampTooShort, leastRampLength, mostRampTurn } from '../room/ramp';
import type { RampShape } from '../room/ramp.types';
import { LIMITS } from './map-file.config';
import type { RISES } from './map-file.config';
import { AXIS_NAMES, CHECK_TEXT, HULL_TEXT } from './problems.config';

type Rise = (typeof RISES)[number];

/** Takes a complaint: where in the part, and the words for it. */
interface Complaints {
  addIssue(issue: { readonly code: 'custom'; readonly path: (string | number)[]; readonly message: string }): void;
}

interface Corners {
  readonly min: Point;
  readonly max: Point;
}

type Across = readonly [across: number, up: number];

interface Wall extends Corners {
  readonly hole: { readonly min: Across; readonly max: Across };
}

const AXES = [0, 1, 2] as const;
/** Times that are proposed have this many steps in a second. */
const TIME_STEPS = 100;

function complain(to: Complaints, path: (string | number)[], message: string): void {
  to.addIssue({ code: 'custom', path, message });
}

function thinAxes({ min, max }: Corners): (typeof AXES)[number][] {
  return AXES.filter((axis) => max[axis] - min[axis] < LIMITS.leastSize);
}

/** Both corners the right way around, with room between them. */
export function checkBox(box: Corners, to: Complaints): void {
  const { min, max } = box;
  for (const axis of thinAxes(box)) complain(to, ['max', axis], CHECK_TEXT.box(AXIS_NAMES[axis], min[axis], max[axis]));
}

export function checkWedge(wedge: Corners & { readonly low?: number }, to: Complaints): void {
  checkBox(wedge, to);
  const { min, max, low = 0 } = wedge;
  const height = max[1] - min[1];
  if (height > 0 && low > height - LIMITS.leastSize) complain(to, ['low'], CHECK_TEXT.wedge(low, height));
  else if (low > 0 && low < LIMITS.leastSize) complain(to, ['low'], CHECK_TEXT.wedgeLow(low));
}

export function checkPlatform(platform: Corners & { readonly travel: Point; readonly seconds: number }, to: Complaints): void {
  checkBox(platform, to);
  const { travel, seconds } = platform;
  // The schema says so itself when it takes no time at all.
  if (seconds < LIMITS.travelSeconds.min) return;
  const speed = length(travel) / seconds;
  if (speed > LIMITS.platformSpeed) complain(to, ['seconds'], CHECK_TEXT.platformSpeed(Math.ceil(speed), leastSeconds(travel)));
}

/** The shortest time that a platform may take for its way, with a digit more than it needs. */
export function leastSeconds(travel: Point): number {
  return Math.max(LIMITS.travelSeconds.min, Math.ceil((length(travel) / LIMITS.platformSpeed) * TIME_STEPS) / TIME_STEPS);
}

/** Each step has a size of its own. */
export function checkStairs(stairs: Corners & { readonly rise: Rise; readonly steps: number }, to: Complaints): void {
  checkBox(stairs, to);
  if (thinAxes(stairs).length > 0) return;
  const { min, max, rise, steps } = stairs;
  const along = rise === 'north' || rise === 'south' ? 2 : 0;
  const least = Math.min(max[1] - min[1], max[along] - min[along]);
  if (least / steps < LIMITS.leastSize) complain(to, ['steps'], CHECK_TEXT.steps(steps, Math.floor(least / LIMITS.leastSize)));
}

/** A bend has to go around the solid and not through it. */
export function checkRamp(ramp: RampShape, to: Complaints): void {
  if (!isRampTooShort(ramp)) return;
  const reach = insideReach(ramp);
  const least = leastRampLength(ramp);
  const most = mostRampTurn(ramp);
  const ways = [
    ...(least <= LIMITS.coordinate ? [CHECK_TEXT.rampLonger(least)] : []),
    ...(most > 0 ? [CHECK_TEXT.rampStraighter(ramp.turn ?? 0, most)] : []),
  ];
  const text = reach > 0 ? CHECK_TEXT.rampTight(ramp.length, reach) : CHECK_TEXT.rampPieces(countPieces(ramp));
  complain(to, ['length'], `${text} ${CHECK_TEXT.rampWays(ways)}`);
}

/** How long a wall is on its wide side, and how high. */
export function wallSize({ min, max }: Corners): { readonly isAlongX: boolean; readonly size: Across } {
  const [x, y, z] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return { isAlongX: x >= z, size: [Math.max(x, z), y] };
}

/** The hole of a wall, and which edges of the wall it reaches. The last digits of a sum do not count. */
export function holeEdges(window: Wall): Wall['hole'] & { readonly reaches: Record<'min' | 'max', readonly [across: boolean, up: boolean]> } {
  const { size } = wallSize(window);
  const { min, max } = window.hole;
  return {
    min,
    max,
    reaches: {
      min: [min[0] <= MERGE_EPSILON, min[1] <= MERGE_EPSILON],
      max: [max[0] >= size[0] - MERGE_EPSILON, max[1] >= size[1] - MERGE_EPSILON],
    },
  };
}

export function checkWindow(window: Wall, to: Complaints): void {
  checkBox(window, to);
  if (thinAxes(window).length > 0) return;
  const { size } = wallSize(window);
  const { min, max, reaches } = holeEdges(window);
  for (const axis of [0, 1] as const) {
    const name = CHECK_TEXT.holeAxes[axis];
    if (max[axis] - min[axis] < LIMITS.leastSize) complain(to, ['hole', 'max', axis], CHECK_TEXT.holeSize(name, min[axis], max[axis]));
    else if (min[axis] < -MERGE_EPSILON || max[axis] > size[axis] + MERGE_EPSILON) {
      complain(to, ['hole', 'max', axis], CHECK_TEXT.holeOutside(name, min[axis], max[axis], size[axis]));
    } else {
      const strips = { min: min[axis], max: size[axis] - max[axis] };
      for (const end of ['min', 'max'] as const) {
        if (reaches[end][axis] || strips[end] >= LIMITS.leastSize) continue;
        complain(to, ['hole', end, axis], CHECK_TEXT.holeStrip(end, name, strips[end], end === 'min' ? 0 : size[axis]));
      }
    }
  }
  if ([...reaches.min, ...reaches.max].every(Boolean)) complain(to, ['hole'], CHECK_TEXT.holeOnly);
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
