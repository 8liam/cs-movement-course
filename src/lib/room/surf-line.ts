import { boundsOf } from '../geometry/convex';
import type { Box, Point } from '../geometry/geometry.types';
import { layKeyhole } from './keyhole';
import type { WallPiece } from './keyhole.types';
import { from, layRamp, rampPieces } from './ramp';
import type { Cursor, Ramp } from './ramp.types';
import { FREE_MOVEMENT, SURF_PRESPEED, WALL_THICKNESS } from './room.config';
import { buildShell } from './room-shell';
import type { RoomBuilder, RoomDefinition, Spawn } from './room.types';
import { DEPTHS, FALL_ROOM, FINISH_SIGN, FLOOR_REACH, HALL_MARGIN, KEYHOLE_REACH, SIGN, START, WALL_BELOW, WALL_TOP, WINDOW, ZONE_HEIGHT } from './surf-line.config';
import type { BoxPlan, HolePlan, SectionPlan, SurfLevelPlan, StonePlan, SurfStagePlan, WedgePlan } from './surf-line.types';

/** One stage in room coordinates. */
export interface SurfStage {
  readonly name: string;
  readonly ramps: readonly Ramp[];
  readonly blocks: readonly Box[];
  readonly wedges: readonly (readonly Point[])[];
  readonly walls: readonly Box[];
  /** Walls with a hole in them. */
  readonly glass: readonly Box[];
  readonly keyholes: readonly WallPiece[];
  readonly water: readonly Box[];
  readonly resets: readonly Box[];
  readonly pad: Box;
  readonly trigger: Box;
  /** Its pad is somewhere else, and the trigger leads there. */
  readonly isWarp: boolean;
  /** Where a fall in the next stage goes back to. */
  readonly spawn: Spawn;
  /** The far edge of the pad, where the next stage is measured from. */
  readonly end: Cursor;
}

interface PlacedSection {
  readonly plan: SectionPlan;
  readonly cursor: Cursor;
}

export type SurfLevelRoom = Pick<
  RoomDefinition,
  'settings' | 'prespeed' | 'score' | 'bounds' | 'killY' | 'lowest' | 'mist' | 'spawn' | 'build'
>;

export interface SurfLevel {
  readonly stages: readonly SurfStage[];
  readonly start: Box;
  readonly room: SurfLevelRoom;
}

function place(section: Cursor, { ahead, right, up }: BoxPlan): Box {
  return boundsOf([from(section, ahead[0], right[0], up[0]), from(section, ahead[1], right[1], up[1])]);
}

/** The wall around a hole, in up to four pieces. A hole may reach the edge of its wall. */
function around({ ahead, right, up, hole }: HolePlan): BoxPlan[] {
  const [left, end] = hole.right;
  const [low, high] = hole.up;
  const pieces: BoxPlan[] = [
    { ahead, right: [right[0], left], up },
    { ahead, right: [end, right[1]], up },
    { ahead, right: [left, end], up: [up[0], low] },
    { ahead, right: [left, end], up: [high, up[1]] },
  ];
  return pieces.filter((piece) => piece.right[1] > piece.right[0] && piece.up[1] > piece.up[0]);
}

/** The wall behind a stone. Its hole fits a player who just jumped off, and hardly anyone who comes down further on. */
function windowBehind({ ahead: [, end], right: [left, right], up: [, top] }: StonePlan): HolePlan {
  const { depth, beside, height, reach } = WINDOW;
  return {
    ahead: [end, end + depth],
    right: [left - reach.side, right + reach.side],
    up: [top - reach.down, top + reach.up],
    hole: { right: [left - beside, right + beside], up: [top - reach.down, top + height] },
  };
}

function layWedge(section: Cursor, { ahead: [near, far], right: [left, end], up: [first, last], bottom }: WedgePlan): Point[] {
  return [
    from(section, near, left, bottom),
    from(section, near, end, bottom),
    from(section, far, left, bottom),
    from(section, far, end, bottom),
    from(section, near, left, first),
    from(section, near, end, first),
    from(section, far, left, last),
    from(section, far, end, last),
  ];
}

/** Puts each section where the one before it says. */
function placeSections(start: Cursor, plans: readonly SectionPlan[]): PlacedSection[] {
  let cursor = start;
  return plans.map((plan) => {
    const [ahead, right, up] = plan.at;
    cursor = { at: from(cursor, ahead, right, up), yaw: cursor.yaw + (plan.turn ?? 0) };
    return { plan, cursor };
  });
}

function layStage(start: Cursor, { name, sections: plans, pad, warp }: SurfStagePlan): SurfStage {
  const sections = placeSections(start, plans);
  const lay = (pick: (section: SectionPlan) => readonly BoxPlan[] | undefined): Box[] =>
    sections.flatMap(({ plan, cursor }) => (pick(plan) ?? []).map((box) => place(cursor, box)));
  const last = sections.at(-1)?.cursor;
  if (last === undefined) throw new Error(`Stage "${name}" has no sections.`);
  const base = warp ?? last;
  const ground = place(base, pad);
  const middle = from(base, (pad.ahead[0] + pad.ahead[1]) / 2, (pad.right[0] + pad.right[1]) / 2, pad.up[1]);
  const ramps = sections.flatMap(({ plan, cursor }) =>
    (plan.ramps ?? []).map((ramp) => ({
      top: { at: from(cursor, ...ramp.at), yaw: cursor.yaw + (ramp.yaw ?? 0) },
      plan: ramp,
    })),
  );
  return {
    name,
    ramps: ramps.map(({ top, plan }) => layRamp(top, plan).ramp),
    keyholes: ramps.flatMap(({ top, plan }) => (plan.isOpen ? [] : layKeyhole(top, plan, { ...KEYHOLE_REACH, ...plan.reach }))),
    blocks: lay(({ blocks }) => blocks),
    wedges: sections.flatMap(({ plan, cursor }) => (plan.wedges ?? []).map((wedge) => layWedge(cursor, wedge))),
    walls: lay(({ walls }) => walls),
    glass: lay(({ holes = [], blocks = [], floors = [], panes = [] }) => [
      ...floors,
      ...panes,
      ...[...holes, ...blocks.filter(({ hasWindow }) => hasWindow).map(windowBehind)].flatMap(around),
    ]),
    water: lay(({ water }) => water),
    resets: [
      ...lay(({ resets }) => resets),
      ...lay(({ floors }) => floors?.map((floor) => ({ ...floor, up: [floor.up[1], floor.up[1] + FLOOR_REACH] }))),
    ],
    pad: ground,
    trigger: place(last, pad.trigger),
    isWarp: warp !== undefined,
    spawn: { at: middle, yaw: base.yaw },
    end: { at: from(base, pad.ahead[1], (pad.right[0] + pad.right[1]) / 2, pad.up[1]), yaw: base.yaw },
  };
}

function cornersOf({ min, max }: Box): Point[] {
  return [min, max];
}

function lowestOf({ ramps, blocks, trigger, isWarp, pad }: SurfStage): number {
  return Math.min(isWarp ? trigger.min[1] : pad.min[1], ...blocks.map(({ min }) => min[1]), ...ramps.flatMap(({ foot }) => foot.map(([, y]) => y))) - FALL_ROOM;
}

function hallAround(stages: readonly SurfStage[]): Box {
  const everything = boundsOf(
    stages.flatMap(({ ramps, blocks, wedges, walls, glass, keyholes, water, pad, trigger, isWarp }) => [
      // The gate at the end of a stage that goes on somewhere else.
      ...(isWarp ? cornersOf(trigger) : []),
      ...keyholes.flat(),
      ...wedges.flat(),
      ...[...blocks, ...walls, ...glass, ...water, pad].flatMap(cornersOf),
      ...ramps.flatMap(({ ridge, foot, back }) => [...ridge, ...foot, ...back]),
    ]),
  );
  const { min, max } = everything;
  return {
    min: [
      Math.min(-START.width, Math.floor(min[0]) - HALL_MARGIN),
      Math.floor(min[1]) - WALL_BELOW,
      Math.floor(min[2]) - HALL_MARGIN,
    ],
    max: [Math.max(START.width, Math.ceil(max[0]) + HALL_MARGIN), Math.max(WALL_TOP, Math.ceil(max[1])), 0],
  };
}

/** Lays a level out once. The room and the tests both read the result. */
export function laySurfLevel({ stages: plans, startSign }: SurfLevelPlan): SurfLevel {
  let end: Cursor = { at: [0, 0, -START.length], yaw: 0 };
  const stages = plans.map((plan) => {
    const stage = layStage(end, plan);
    ({ end } = stage);
    return stage;
  });
  const bounds = hallAround(stages);
  const wallBottom = bounds.min[1];
  const start: Box = {
    min: [-START.width / 2, -WALL_THICKNESS, -START.length],
    max: [START.width / 2, 0, -WALL_THICKNESS],
  };
  const lowest = stages.map(lowestOf);

  const buildPad = (builder: RoomBuilder, { pad, trigger, spawn, isWarp }: SurfStage, index: number): void => {
    const next = stages[index + 1];
    const { at, yaw } = spawn;
    builder.box(pad.min, pad.max, next === undefined ? 'goal' : 'start');
    if (next === undefined) {
      builder.zone('finish', trigger.min, trigger.max);
      builder.floorText(FINISH_SIGN, { at, yaw, size: SIGN.padSize, tone: 'paper' });
      return;
    }
    builder.stage({ zone: trigger, spawn, lowest: lowest[index + 1] ?? wallBottom, isWarp });
    builder.floorText(`${index + 2}  ${next.name}`, { at, yaw, size: SIGN.padSize });
  };

  const build = (builder: RoomBuilder): void => {
    buildShell(builder, bounds, { wallBottom, wallTop: bounds.max[1] });
    builder.box(start.min, start.max, 'start');
    builder.zone('start', [start.min[0], 0, start.min[2]], [start.max[0], ZONE_HEIGHT, start.max[2]]);
    builder.floorText(startSign, { at: [0, 0, -START.length / 2], size: SIGN.size });
    for (const [index, stage] of stages.entries()) {
      for (const ramp of stage.ramps) for (const { points, ruling } of rampPieces(ramp)) builder.slope(points, ruling);
      for (const { min, max } of stage.walls) builder.box(min, max);
      for (const { min, max } of stage.glass) builder.box(min, max, 'glass');
      for (const piece of stage.keyholes) builder.hull(piece, 'glass');
      for (const { min, max } of stage.blocks) builder.box(min, max, 'floor');
      for (const points of stage.wedges) builder.hull(points, 'floor');
      for (const { min, max } of stage.water) builder.water(min, max);
      for (const { min, max } of stage.resets) builder.zone('reset', min, max);
      buildPad(builder, stage, index);
    }
  };

  return {
    stages,
    start,
    room: {
      settings: FREE_MOVEMENT,
      prespeed: SURF_PRESPEED,
      score: 'time',
      bounds,
      killY: wallBottom + DEPTHS.kill,
      ...(lowest[0] === undefined ? {} : { lowest: lowest[0] }),
      mist: { top: wallBottom + DEPTHS.mistTop, bottom: wallBottom + DEPTHS.mistBottom },
      spawn: { at: [0, 0, -START.spawnBack], yaw: 0 },
      build,
    },
  };
}
