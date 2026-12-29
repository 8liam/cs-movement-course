import { CONTENTS_SOLID, World, beginTrace, clipTraceToBrushes, copy, createTraceResult, endTrace, pointInBrush, vec3 } from '@unsurf/cs-movement';
import type { Brush, TraceResult, Vec3 } from '@unsurf/cs-movement';
import type { BuiltPlatform } from '../room/room.types';
import { progressAt } from './platform-way';

/** A platform on its way: where it was one tick ago, and where it is now. */
export interface Mover {
  readonly platform: BuiltPlatform;
  readonly before: Brush;
  readonly now: Brush;
  /** From where its way begins. */
  readonly shift: Vec3;
  /** What it did in this tick. */
  readonly step: Vec3;
}

function copyOf({ min, max, planes }: Brush): Brush {
  return { min: vec3(min.x, min.y, min.z), max: vec3(max.x, max.y, max.z), planes: planes.map(({ normal, dist }) => ({ normal, dist })) };
}

function put(brush: Brush, from: Brush, { x, y, z }: Readonly<Vec3>): void {
  brush.min.x = from.min.x + x;
  brush.min.y = from.min.y + y;
  brush.min.z = from.min.z + z;
  brush.max.x = from.max.x + x;
  brush.max.y = from.max.y + y;
  brush.max.z = from.max.z + z;
  let index = 0;
  for (const { normal, dist } of from.planes) {
    const plane = brush.planes[index++];
    if (plane !== undefined) plane.dist = dist + (normal.x * x + normal.y * y + normal.z * z);
  }
}

/** The sweep of a hull through one brush, whatever else is there. */
export function traceBrush(start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3, brush: Brush, out: TraceResult): TraceResult {
  beginTrace(start, end, mins, maxs, out);
  clipTraceToBrushes([brush], CONTENTS_SOLID, out);
  endTrace(out);
  return out;
}

/**
 * A room with its platforms where one player has them. The still part belongs to the room and is shared:
 * a ghost and a replay are at another time and have platforms of their own.
 */
export class MoverWorld extends World {
  readonly movers: readonly Mover[];
  readonly still: World;
  private readonly brushes: readonly Brush[];
  private readonly own = createTraceResult();
  /** The tick for which `now` holds, so that nothing is worked out twice. */
  private ticks = -1;
  private tickRate = 0;

  constructor(still: World, platforms: readonly BuiltPlatform[]) {
    super();
    this.still = still;
    this.solids = still.solids;
    this.ladders = still.ladders;
    this.water = still.water;
    this.movers = platforms.map((platform) => ({ platform, before: copyOf(platform.brush), now: copyOf(platform.brush), shift: vec3(), step: vec3() }));
    this.brushes = this.movers.map(({ now }) => now);
  }

  /** Puts every platform where it is so many ticks after the spawn. It depends on nothing else. */
  place(ticks: number, tickRate: number): void {
    if (ticks === this.ticks && tickRate === this.tickRate) return;
    this.ticks = ticks;
    this.tickRate = tickRate;
    for (const { platform, now, shift } of this.movers) {
      const progress = progressAt(platform, ticks, tickRate);
      const [x, y, z] = platform.travel;
      shift.x = x * progress;
      shift.y = y * progress;
      shift.z = z * progress;
      put(now, platform.brush, shift);
    }
  }

  /** Goes on by one tick from there. */
  advance(ticks: number, tickRate: number): void {
    this.place(ticks, tickRate);
    for (const { platform, before, shift, step } of this.movers) {
      put(before, platform.brush, shift);
      copy(step, shift);
    }
    this.place(ticks + 1, tickRate);
    for (const { shift, step } of this.movers) {
      step.x = shift.x - step.x;
      step.y = shift.y - step.y;
      step.z = shift.z - step.z;
    }
  }

  /** The same as `trace`, as if one platform was not there. */
  traceWithout(mover: Mover, start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3, out: TraceResult): TraceResult {
    return this.traceWith(this.brushes.filter((brush) => brush !== mover.now), start, end, mins, maxs, out);
  }

  override trace(start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3, out: TraceResult = createTraceResult()): TraceResult {
    return this.traceWith(this.brushes, start, end, mins, maxs, out);
  }

  private traceWith(brushes: readonly Brush[], start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3, out: TraceResult): TraceResult {
    this.still.trace(start, end, mins, maxs, out);
    if (out.fraction === 0) return out;
    const { own } = this;
    beginTrace(start, end, mins, maxs, own);
    clipTraceToBrushes(brushes, CONTENTS_SOLID, own);
    endTrace(own);
    if (own.startSolid) {
      out.startSolid = true;
      out.contents = own.contents;
    }
    if (own.allSolid) out.allSolid = true;
    if (own.fraction >= out.fraction) return out;
    out.fraction = own.fraction;
    out.normal = own.normal;
    out.contents = own.contents;
    copy(out.endPos, own.endPos);
    return out;
  }

  override pointContents(point: Vec3): number {
    return this.movers.some(({ now }) => pointInBrush(point, now)) ? CONTENTS_SOLID : this.still.pointContents(point);
  }
}
