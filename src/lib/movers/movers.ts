import {
  GROUND_TRACE_DIST,
  NON_JUMP_VELOCITY,
  STANDABLE_NORMAL,
  STEP_HEIGHT,
  copy,
  createTraceResult,
  set,
  vec3,
} from '@unsurf/cs-movement';
import type { PlayerController, Vec3, World } from '@unsurf/cs-movement';
import type { BuiltRoom } from '../map/map.types';
import { MoverWorld, traceBrush } from './mover-world';
import type { Mover } from './mover-world';
import { LEVEL } from './movers.config';

/** A place on a platform, wherever that goes. */
export interface Footing {
  readonly platform: number;
  /** From where the platform was at the time to where its way begins. */
  readonly back: readonly [x: number, y: number, z: number];
}

/**
 * What the platforms and boosters of a room do to one player.
 *
 * Whoever stands on a platform goes where it goes, and their speed is measured on it. Leaving it adds the
 * speed of the platform, landing on it takes that away, so a jump goes on as it began. A platform in the
 * way of a player moves them and gives no speed. Without room for that they are crushed.
 *
 * Nothing is remembered from one tick to the next: it all follows from the player and from the ticks since
 * the spawn. So a copy of a player is complete without it.
 */
export class Movers {
  /** Where the player lives: the room, with its platforms in it. */
  readonly world: World;
  private readonly moving: MoverWorld | null;
  private readonly boosters: BuiltRoom['boosters'];
  /** A booster had the player in the last tick. */
  isBoosted = false;
  /** The platform under the player when the tick began. */
  private ridden: Mover | null = null;
  private readonly start = vec3();
  private readonly end = vec3();
  private readonly trace = createTraceResult();
  /** Platforms that the player was in already. The physics gets them out, or they wait until it is gone. */
  private readonly inside = new Set<Mover>();

  constructor({ world, platforms, boosters }: Pick<BuiltRoom, 'world' | 'platforms' | 'boosters'>) {
    this.moving = platforms.length === 0 ? null : new MoverWorld(world, platforms);
    this.world = this.moving ?? world;
    this.boosters = boosters;
  }

  /** The platform under a player who stands, so many ticks after the spawn. Null for any other ground. */
  footingOf(player: PlayerController, ticks: number, tickRate: number): Footing | null {
    const { moving } = this;
    if (moving === null) return null;
    moving.place(ticks, tickRate);
    const mover = this.under(player, 'now');
    if (mover === null) return null;
    return { platform: moving.movers.indexOf(mover), back: [-mover.shift.x, -mover.shift.y, -mover.shift.z] };
  }

  /** Moves a place on a platform to where that is now. */
  follow({ x, y, z }: Readonly<Vec3>, { platform, back }: Footing, ticks: number, tickRate: number): Vec3 {
    this.moving?.place(ticks, tickRate);
    const shift = this.moving?.movers[platform]?.shift ?? vec3();
    return vec3(x + (back[0] + shift.x), y + (back[1] + shift.y), z + (back[2] + shift.z));
  }

  /** Is there room at this place, with the platforms as they are now? */
  isFree(at: Vec3, mins: Vec3, maxs: Vec3, ticks: number, tickRate: number): boolean {
    this.moving?.place(ticks, tickRate);
    return this.world.isPositionFree(at, mins, maxs);
  }

  /** Call before the physics of a tick. The platforms go on, and take the player along. False when that crushed them. */
  beforeTick(player: PlayerController, ticks: number, tickRate: number): boolean {
    copy(this.start, player.origin);
    this.ridden = null;
    const { moving } = this;
    if (moving === null) return true;
    moving.advance(ticks, tickRate);
    this.ridden = this.under(player, 'before');
    if (this.ridden !== null) this.carry(player, this.ridden);
    this.inside.clear();
    for (const mover of moving.movers) this.push(player, mover, tickRate);
    return !moving.movers.some((mover) => !this.inside.has(mover) && this.isIn(player, mover));
  }

  /** Call right after it. */
  afterTick(player: PlayerController, tickRate: number): void {
    this.changeGround(player, tickRate);
    this.isBoosted = false;
    for (const { brush, push: [x, y, z], speed } of this.boosters) {
      const { fraction, startSolid } = traceBrush(this.start, player.origin, player.mins, player.maxs, brush, this.trace);
      if (fraction === 1 && !startSolid) continue;
      this.isBoosted = true;
      const { velocity } = player;
      const missing = speed - (velocity.x * x + velocity.y * y + velocity.z * z);
      if (missing <= 0) continue;
      velocity.x += x * missing;
      velocity.y += y * missing;
      velocity.z += z * missing;
    }
    // The physics holds whoever is slower than this on the ground.
    if (this.isBoosted && player.velocity.y > NON_JUMP_VELOCITY) player.onGround = false;
  }

  /** The platform that carries a player. Still ground at the same height goes first. */
  private under({ onGround, origin, mins, maxs }: PlayerController, when: 'before' | 'now'): Mover | null {
    const { moving, trace } = this;
    if (moving === null || !onGround) return null;
    const down = set(this.end, origin.x, origin.y - GROUND_TRACE_DIST, origin.z);
    const drop = (): number => (trace.normal !== null && trace.normal.y >= STANDABLE_NORMAL ? trace.fraction * GROUND_TRACE_DIST : Infinity);
    let least = Infinity;
    let found: Mover | null = null;
    for (const mover of moving.movers) {
      traceBrush(origin, down, mins, maxs, mover[when], trace);
      if (trace.fraction === 1 || trace.startSolid || drop() >= least) continue;
      least = drop();
      found = mover;
    }
    if (found === null) return null;
    moving.still.trace(origin, down, mins, maxs, trace);
    return trace.fraction < 1 && drop() <= least + LEVEL ? null : found;
  }

  /** Along with the platform, as far as the room allows. */
  private carry(player: PlayerController, mover: Mover): void {
    const { x, y, z } = mover.step;
    const from = vec3(player.origin.x, player.origin.y, player.origin.z);
    if (this.shift(player, mover, x, y, z)) return;
    // Along a wall, or under a ceiling, the rest of the way still counts.
    copy(player.origin, from);
    this.shift(player, mover, 0, y, 0);
    this.shift(player, mover, x, 0, 0);
    this.shift(player, mover, 0, 0, z);
  }

  /** Out of the way of a platform, along the side that it comes with. */
  private push(player: PlayerController, mover: Mover, tickRate: number): void {
    const { start, end, trace } = this;
    const { origin, velocity, mins, maxs } = player;
    const { step } = mover;
    // Seen from the platform it is the player who moves. So none is too thin or too fast to be noticed.
    const [x, y, z] = [origin.x - start.x - step.x, origin.y - start.y - step.y, origin.z - start.z - step.z];
    set(end, start.x + x, start.y + y, start.z + z);
    const { fraction, normal, startSolid } = traceBrush(start, end, mins, maxs, mover.before, trace);
    if (startSolid) this.inside.add(mover);
    if (startSolid || fraction === 1 || normal === null) return;
    const depth = -(x * normal.x + y * normal.y + z * normal.z) * (1 - fraction);
    if (depth <= 0) return;
    const { x: nx, y: ny, z: nz } = normal;
    const from = vec3(origin.x, origin.y, origin.z);
    if (!this.shift(player, mover, nx * depth, ny * depth, nz * depth) && Math.abs(ny) < STANDABLE_NORMAL) {
      // Up a step or a slope, as if they had walked.
      const reached = vec3(origin.x, origin.y, origin.z);
      copy(origin, from);
      this.shift(player, mover, 0, STEP_HEIGHT, 0);
      const isOver = this.shift(player, mover, nx * depth, 0, nz * depth);
      this.shift(player, mover, 0, from.y - origin.y, 0);
      if (!isOver) copy(origin, reached);
    }
    // Lifted from below, a player who is not faster has landed.
    if (ny >= STANDABLE_NORMAL && velocity.y > 0 && velocity.y <= step.y * tickRate) velocity.y = 0;
  }

  /** False when something else was in the way. */
  private shift({ origin, mins, maxs }: PlayerController, mover: Mover, x: number, y: number, z: number): boolean {
    const { moving, end, trace } = this;
    if (moving === null) return false;
    set(end, origin.x + x, origin.y + y, origin.z + z);
    moving.traceWithout(mover, origin, end, mins, maxs, trace);
    copy(origin, trace.endPos);
    return trace.fraction === 1;
  }

  private isIn({ origin, mins, maxs }: PlayerController, { now }: Mover): boolean {
    return traceBrush(origin, origin, mins, maxs, now, this.trace).startSolid;
  }

  /** From the speed on one ground to that on the next. */
  private changeGround(player: PlayerController, tickRate: number): void {
    const { ridden } = this;
    const mover = this.under(player, 'now');
    if (mover === ridden) return;
    const { velocity, landingVelocity, onGround, groundTicksSinceLanding } = player;
    if (ridden !== null) {
      velocity.x += ridden.step.x * tickRate;
      velocity.z += ridden.step.z * tickRate;
      if (!onGround) velocity.y += ridden.step.y * tickRate;
    }
    if (mover === null) return;
    // What the physics remembers of a landing, for the hop after it, is about the same ground.
    for (const speed of groundTicksSinceLanding === 0 ? [velocity, landingVelocity] : [velocity]) {
      speed.x -= mover.step.x * tickRate;
      speed.z -= mover.step.z * tickRate;
    }
  }
}

/** Null for a room without any, which then costs nothing. */
export function moversOf(room: BuiltRoom): Movers | null {
  return room.platforms.length + room.boosters.length === 0 ? null : new Movers(room);
}
