import { boundsOf } from '../geometry/convex';
import type { Box, Point } from '../geometry/geometry.types';
import { BLOCK_DEPTH, FINISH, GRID, LADDER_DEPTH, LADDER_WALL_DEPTH } from './hop-path.config';
import type {
  BlockPlan,
  HopPath,
  HopPlan,
  LadderPlan,
  PlacedHop,
  SurfPlan,
  WallPlan,
} from './hop-path.types';
import { from, layRamp } from './ramp';
import type { Cursor } from './ramp.types';

/** Where the way goes on, and how much of the last thing is still ahead of there. */
interface Place {
  readonly cursor: Cursor;
  readonly reach: number;
}

interface Laid {
  readonly hop: PlacedHop;
  readonly walls: readonly Box[];
  readonly end: Place;
}

function near(value: number): number {
  return Math.round(value * GRID) / GRID;
}

function snap([x, y, z]: Point): Point {
  return [near(x), near(y), near(z)];
}

function boxAt(cursor: Cursor, { ahead, right, up }: WallPlan): Box {
  return boundsOf([from(cursor, ahead[0], right[0], up[0]), from(cursor, ahead[1], right[1], up[1])].map(snap));
}

function turned({ at, yaw }: Cursor, turn = 0): Cursor {
  return { at, yaw: yaw + turn };
}

function layBlock({ cursor, reach }: Place, plan: BlockPlan): Laid {
  const { name, gap, aside = 0, rise = 0, turn = 0, width, length, walls = [], stage } = plan;
  const here: Cursor = { at: snap(from(cursor, reach + gap + length / 2, aside, rise)), yaw: cursor.yaw };
  const { min, max } = boxAt(here, {
    ahead: [-length / 2, length / 2],
    right: [-width / 2, width / 2],
    up: [-BLOCK_DEPTH, 0],
  });
  const onward = turned(here, turn);
  const surface = name === FINISH ? 'goal' : stage === undefined ? 'block' : 'start';
  return {
    hop: {
      kind: 'block',
      name,
      cursor: onward,
      ledge: { x: [min[0], max[0]], z: [min[2], max[2]], top: max[1], bottom: min[1], surface },
      ...(stage === undefined ? {} : { stage }),
    },
    walls: walls.map((wall) => boxAt(onward, wall)),
    end: { cursor: onward, reach: (turn % 180 === 0 ? length : width) / 2 },
  };
}

function layLadder({ cursor, reach }: Place, plan: LadderPlan): Laid {
  const { name, gap, aside = 0, rise = 0, turn = 0, width, height, frame, walls = [] } = plan;
  const face: Cursor = { at: snap(from(cursor, reach + gap, aside, rise)), yaw: cursor.yaw };
  const onward = turned(face, turn);
  return {
    hop: {
      kind: 'ladder',
      name,
      normal: snap(from({ at: [0, 0, 0], yaw: cursor.yaw }, -1, 0, 0)),
      rungs: boxAt(face, { ahead: [0, LADDER_DEPTH], right: [-width / 2, width / 2], up: [0, height] }),
      frame: boxAt(face, {
        ahead: [LADDER_DEPTH, LADDER_DEPTH + LADDER_WALL_DEPTH],
        right: [-width / 2 - frame, width / 2 + frame],
        up: [-frame, height + frame],
      }),
    },
    walls: walls.map((wall) => boxAt(onward, wall)),
    end: { cursor: onward, reach: 0 },
  };
}

function laySurf({ cursor, reach }: Place, plan: SurfPlan): Laid {
  const { ramp, end } = layRamp({ at: from(cursor, reach + plan.gap, plan.aside, -plan.drop), yaw: cursor.yaw }, plan);
  return { hop: { kind: 'ramp', name: plan.name, ramp }, walls: [], end: { cursor: end, reach: 0 } };
}

function layHop(at: Place, plan: HopPlan): Laid {
  if (plan.kind === 'block') return layBlock(at, plan);
  return plan.kind === 'ladder' ? layLadder(at, plan) : laySurf(at, plan);
}

/** Lays out a course hop by hop, each one measured from the one before. `start` is the edge it begins at. */
export function layHopPath(start: Cursor, plans: readonly HopPlan[]): HopPath {
  const hops: PlacedHop[] = [];
  const walls: Box[] = [];
  let at: Place = { cursor: start, reach: 0 };
  for (const plan of plans) {
    const laid = layHop(at, plan);
    hops.push(laid.hop);
    walls.push(...laid.walls);
    at = laid.end;
  }
  return { hops, walls };
}

