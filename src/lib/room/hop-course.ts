import { boundsOf } from '../geometry/convex';
import type { Box, Point } from '../geometry/geometry.types';
import { FALL_ROOM, HALL, KILL_ROOM, MIST, SIGN, TRIGGER, ZONE_HEIGHT } from './hop-course.config';
import type { HopPath, PlacedBlock, PlacedHop } from './hop-path.types';
import { buildLedge } from './ledge';
import { rampPieces } from './ramp';
import { WALL_THICKNESS } from './room.config';
import { buildShell } from './room-shell';
import type { RoomBuilder, RoomDefinition } from './room.types';

export interface HopStart {
  readonly length: number;
  readonly halfWidth: number;
  readonly spawnZ: number;
}

export interface HopCourse {
  readonly start: HopStart;
  /** Painted where a run begins. */
  readonly sign: string;
  /** The last hop is the finish. */
  readonly path: HopPath;
}

function boxOf(hop: PlacedHop): Box {
  if (hop.kind === 'ramp') return boundsOf([...hop.ramp.ridge, ...hop.ramp.foot, ...hop.ramp.back]);
  if (hop.kind === 'ladder') return boundsOf([hop.frame.min, hop.frame.max, hop.rungs.min, hop.rungs.max]);
  const { x, z, bottom, top } = hop.ledge;
  return { min: [x[0], bottom, z[0]], max: [x[1], top, z[1]] };
}

/** What has to be stood on, ridden or climbed. Its lower end is where a fall begins. */
function lowestOf(hops: readonly PlacedHop[]): number {
  return Math.min(...hops.map((hop) => (hop.kind === 'block' ? hop.ledge.top : boxOf(hop).min[1])));
}

/** Hops from each pad to the next one, both included. The first stage begins at the start. */
export function stagesOf(hops: readonly PlacedHop[]): PlacedHop[][] {
  const stages: PlacedHop[][] = [[]];
  for (const hop of hops) {
    stages.at(-1)?.push(hop);
    if (hop.kind === 'block' && hop.stage !== undefined) stages.push([hop]);
  }
  return stages;
}

export function boundsOfCourse({ start, path: { hops, walls } }: HopCourse): Box {
  const { min, max } = boundsOf([
    [-start.halfWidth, 0, -start.length],
    [start.halfWidth, 0, 0],
    ...[...hops.map(boxOf), ...walls].flatMap((box) => [box.min, box.max]),
  ]);
  const { around, above, below } = HALL;
  return {
    min: [Math.floor(min[0]) - around, Math.floor(min[1]) - below, Math.floor(min[2]) - around],
    max: [Math.ceil(max[0]) + around, Math.ceil(max[1]) + above, 0],
  };
}

function buildStart(builder: RoomBuilder, { start: { length, halfWidth }, sign }: HopCourse): void {
  builder.box([-halfWidth, -WALL_THICKNESS, -length], [halfWidth, 0, -WALL_THICKNESS], 'start');
  builder.zone('start', [-halfWidth, 0, -length], [halfWidth, ZONE_HEIGHT, -WALL_THICKNESS]);
  builder.floorText(sign, { at: [0, 0, -length / 2], size: SIGN.start });
}

function buildPad(builder: RoomBuilder, { ledge, cursor, stage = '' }: PlacedBlock, number: number, lowest: number): void {
  const { x, z, top } = ledge;
  const { around, height } = TRIGGER;
  const [atX, , atZ] = cursor.at;
  const at: Point = [atX, top, atZ];
  builder.stage({
    zone: { min: [x[0] - around, top, z[0] - around], max: [x[1] + around, top + height, z[1] + around] },
    spawn: { at, yaw: cursor.yaw },
    lowest,
  });
  builder.floorText(`${number}\n${stage}`, { at, yaw: cursor.yaw, size: SIGN.pad });
}

function buildFinish(builder: RoomBuilder, { ledge, cursor }: PlacedBlock): void {
  const { x, z, top } = ledge;
  builder.zone('finish', [x[0], top, z[0]], [x[1], top + ZONE_HEIGHT, z[1]]);
  builder.floorText('FINISH', { at: cursor.at, yaw: cursor.yaw, size: SIGN.finish, tone: 'paper' });
}

function buildHop(builder: RoomBuilder, hop: PlacedHop): void {
  switch (hop.kind) {
    case 'block':
      buildLedge(builder, hop.ledge);
      return;
    case 'ladder':
      builder.box(hop.frame.min, hop.frame.max, 'wall');
      builder.ladder(hop.rungs.min, hop.rungs.max);
      return;
    case 'ramp':
      for (const { points, ruling } of rampPieces(hop.ramp)) builder.slope(points, ruling);
  }
}

/** A hall over a pit with a course of hops in it: everything in the definition that follows from the layout. */
export function hopRoom(course: HopCourse): Pick<RoomDefinition, 'bounds' | 'killY' | 'lowest' | 'mist' | 'spawn' | 'build'> {
  const { start, path } = course;
  const bounds = boundsOfCourse(course);
  const [bottom, top] = [bounds.min[1], bounds.max[1]];
  const stages = stagesOf(path.hops);
  return {
    bounds,
    killY: bottom + KILL_ROOM,
    lowest: Math.min(0, lowestOf(stages[0] ?? [])) - FALL_ROOM,
    mist: { top: bottom + MIST.top, bottom: bottom + MIST.bottom },
    spawn: { at: [0, 0, start.spawnZ], yaw: 0 },
    build: (builder) => {
      buildShell(builder, bounds, { wallBottom: bottom, wallTop: top });
      buildStart(builder, course);
      for (const hop of path.hops) buildHop(builder, hop);
      for (const { min, max } of path.walls) builder.box(min, max, 'wall');
      for (const [index, stage] of stages.entries()) {
        const [pad] = stage;
        if (index > 0 && pad?.kind === 'block') buildPad(builder, pad, index + 1, lowestOf(stage) - FALL_ROOM);
      }
      const last = path.hops.at(-1);
      if (last?.kind === 'block') buildFinish(builder, last);
    },
  };
}
