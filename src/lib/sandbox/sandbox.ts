import { DEFAULT_SETTINGS, HULL_DUCK_HEIGHT, HULL_HALF_WIDTH, HULL_STAND_HEIGHT, PlayerController, cos, resetKztPrestrafe, resetSimpleKz, set, sin, vec3 } from '@unsurf/cs-movement';
import type { Settings, Vec3 } from '@unsurf/cs-movement';
import { HALF_TURN } from '../geometry/geometry.config';
import type { Box, Point } from '../geometry/geometry.types';
import type { BuiltRoom, SandboxMap } from '../map/map.types';
import { moversOf } from '../movers/movers';
import type { Movers } from '../movers/movers';
import { isFacing } from '../room/portal';
import { HUB_ID } from '../room/room.config';
import type { MovementSettings, RoomId, Spawn, ZoneKind } from '../room/room.types';
import { JumpTracker } from './jump-tracker';
import { FEELS, MIN_JUMP_DISTANCE, SPAWN_LIFT } from './sandbox.config';
import { StartRules } from './start-rules';
import type { Checkpoint, ResetReason, RunState, SandboxEvents } from './sandbox.types';

/** Above the walls still counts as inside: a very high jump is no reason to reset anyone. */
function isAbove({ min, max }: Box, point: Readonly<Vec3>): boolean {
  return point.x >= min[0] && point.x <= max[0] && point.z >= min[2] && point.z <= max[2];
}

/** What a run has gathered, with nothing on the clock yet. */
const NEW_RUN = { ticks: 0, teleports: 0, stage: 0, falls: 0, splits: [] } as const satisfies Omit<RunState, 'phase'>;

export function applyMovement(settings: Settings, movement: MovementSettings): void {
  settings.airAccelerate = movement.airAccelerate;
  settings.autobhop = movement.autobhop;
  settings.bhopSpeedClamp = movement.bhopSpeedClamp;
  settings.noPrestrafe = movement.prestrafe !== 'free';
  const { kztPrestrafe, simpleKz, maxJumpSpeed, friction, accelerate, ladderScaleSpeed } = FEELS[movement.prestrafe];
  Object.assign(settings, { kztPrestrafe, simpleKz, maxJumpSpeed, friction, accelerate, ladderScaleSpeed } satisfies Partial<Settings>);
  settings.stamina.enabled = movement.stamina;
}

/**
 * The game without a screen: one player, the rooms, the clock and the
 * resets. The browser and the tests both run this class, tick by tick.
 */
export class Sandbox {
  readonly map: SandboxMap;
  readonly settings: Settings;
  readonly run: RunState = { phase: 'idle', ...NEW_RUN };
  readonly jumps = new JumpTracker();
  private currentPlayer: PlayerController;
  private readonly startRules = new StartRules();
  private currentRoom: BuiltRoom;
  /** Null in a room without platforms and boosters. */
  private movers: Movers | null;
  private readonly events: SandboxEvents;
  private movementOverride: MovementSettings | null = null;
  private checkpoint: Checkpoint | null = null;
  /** The run a player fell out of into the start zone. A teleport goes on with it. */
  private parkedRun: Omit<RunState, 'phase'> | null = null;

  constructor(map: SandboxMap, events: SandboxEvents = {}) {
    const [first] = map.rooms;
    if (first === undefined) throw new Error('A sandbox needs at least one room.');
    this.map = map;
    this.events = events;
    this.currentRoom = first;
    this.settings = structuredClone(DEFAULT_SETTINGS);
    this.movers = moversOf(first);
    this.currentPlayer = this.newPlayer();
    applyMovement(this.settings, first.definition.settings);
    this.moveToSpawn();
  }

  /** Another one after every change of room: a player belongs to one physics world. */
  get player(): PlayerController {
    return this.currentPlayer;
  }

  get room(): BuiltRoom {
    return this.currentRoom;
  }

  /** Finished and back in the start. A run begins on the spawn, so the clock waits for that. */
  get needsRespawn(): boolean {
    return this.run.phase === 'finished' && this.isAtStart();
  }

  /** The clock in seconds, exactly: both tick rates are powers of two. */
  get seconds(): number {
    return this.run.ticks / this.settings.tickRate;
  }

  /** Since the player was last on the spawn, which is what the place of a platform follows from. Falls and teleports do not stop it. */
  get ticksSinceSpawn(): number {
    return Math.round(this.player.time * this.settings.tickRate);
  }

  /** Whether a booster had the player in the last tick. */
  get isBoosted(): boolean {
    return this.movers?.isBoosted ?? false;
  }

  private get movement(): MovementSettings {
    return this.movementOverride ?? this.currentRoom.definition.settings;
  }

  /** A run needs a place to begin and a place to end. */
  private get hasClock(): boolean {
    const { start, finish } = this.currentRoom.zones;
    return start.length > 0 && finish.length > 0;
  }

  private get allowsCheckpoints(): boolean {
    return this.currentRoom.definition.checkpoints === true;
  }

  get hasCheckpoint(): boolean {
    return this.checkpoint !== null;
  }

  /**
   * Movement settings to use in every room, or null to let each room pick its
   * own. Puts the player on the spawn: the run and the jump in progress began
   * under other settings.
   */
  overrideMovement(movement: MovementSettings | null): void {
    this.movementOverride = movement;
    applyMovement(this.settings, this.movement);
    this.moveToSpawn();
  }

  /** Jumps to the start of a room. */
  enterRoom(id: RoomId): void {
    const room = this.findRoom(id);
    if (room === undefined) throw new Error(`No room "${id}".`);
    this.changeRoom(room);
    this.reset('teleport');
  }

  /** Back to the hub, out of the portal to the room the player was in. False without a hub, or when already there. */
  returnToHub(): boolean {
    const { id } = this.currentRoom.definition;
    const hub = this.findRoom(HUB_ID);
    if (hub === undefined || hub === this.currentRoom) return false;
    this.changeRoom(hub);
    this.moveToSpawn();
    const portal = hub.portals.find(({ to }) => to === id);
    if (portal !== undefined) this.placeAt(portal.exit);
    this.events.onReset?.(hub, 'teleport');
    return true;
  }

  private findRoom(id: RoomId): BuiltRoom | undefined {
    return this.map.rooms.find(({ definition }) => definition.id === id);
  }

  /** Walks a player through a portal they touch. In a map without the room behind it, it is a wall. */
  private takePortal(): boolean {
    const { player, currentRoom } = this;
    const portal = currentRoom.portals.find((candidate) => isFacing(candidate, player.yaw) && this.isInside(candidate.zone));
    const room = portal && this.findRoom(portal.to);
    if (room === undefined) return false;
    this.changeRoom(room);
    this.moveToSpawn();
    this.events.onReset?.(room, 'portal');
    return true;
  }

  /** Back to the start of the current room. */
  reset(reason: ResetReason): void {
    this.moveToSpawn();
    this.events.onReset?.(this.currentRoom, reason);
  }

  /** Remembers where the player stands. False in the air, on a ladder, in water and in a map without checkpoints. */
  setCheckpoint(): boolean {
    const { origin, yaw, pitch, ducked, onGround } = this.player;
    if (!onGround || !this.allowsCheckpoints) return false;
    const at = [origin.x, origin.y, origin.z] as const;
    const footing = this.movers?.footingOf(this.player, this.ticksSinceSpawn, this.settings.tickRate) ?? null;
    this.checkpoint = { at, yaw, pitch, ducked, inStart: this.isTouching('start'), footing };
    return true;
  }

  /**
   * Back to the checkpoint, standing still. The run it was set in goes on, even
   * after a walk into the start zone. A finished one stays finished. False
   * without a checkpoint, in a map that has none, and while a platform is in
   * its place.
   */
  teleport(): boolean {
    const { checkpoint, player, run } = this;
    if (checkpoint === null || !this.allowsCheckpoints) return false;
    const at = this.placeOf(checkpoint);
    if (at === null) return false;
    this.placePlayer(at, checkpoint.yaw, checkpoint.pitch);
    // So that the platform takes them along from the first tick on.
    if (checkpoint.footing !== null) player.onGround = true;
    if (checkpoint.ducked) {
      // There may be no room to stand. The player gets up by itself where there is.
      player.ducked = true;
      player.duckFlag = true;
      player.duckFrac = 1;
      player.prevEye = player.eyeHeight;
      player.currEye = player.eyeHeight;
    }
    this.jumps.cancel();
    if (checkpoint.inStart) {
      // Back in the start, so the run is over right away, even if this very tick leaves the zone again.
      if (run.phase === 'running') this.arm();
      return true;
    }
    if (run.phase === 'finished') return true;
    if (this.parkedRun !== null) {
      Object.assign(run, this.parkedRun);
      this.parkedRun = null;
      run.phase = 'running';
    } else if (run.phase === 'armed') {
      // The checkpoint was set without a run, so there is none to go on with.
      run.phase = 'idle';
    }
    run.teleports++;
    return true;
  }

  /** Where a checkpoint is by now. Null when there is no room, as platforms do not go back in time. */
  private placeOf({ at, footing, ducked }: Checkpoint): Point | null {
    const { movers, ticksSinceSpawn, settings: { tickRate } } = this;
    if (movers === null) return at;
    const spot = footing === null ? vec3(...at) : movers.follow(vec3(...at), footing, ticksSinceSpawn, tickRate);
    const half = HULL_HALF_WIDTH;
    const maxs = vec3(half, ducked ? HULL_DUCK_HEIGHT : HULL_STAND_HEIGHT, half);
    return movers.isFree(spot, vec3(-half, 0, -half), maxs, ticksSinceSpawn, tickRate) ? [spot.x, spot.y, spot.z] : null;
  }

  tick(dt: number): void {
    const { player, movers } = this;
    if (player.input.reset) {
      player.input.reset = false;
      this.reset('player');
      return;
    }
    const tickRate = Math.round(1 / dt);
    if (movers?.beforeTick(player, Math.round(player.time * tickRate), tickRate) === false) {
      // Crushed. The tick counts all the same, for the clock and for the platforms.
      player.time += dt;
      this.moveClock();
      this.fall('fell');
      return;
    }
    this.jumps.beforeTick(player);
    this.startRules.beforeTick(player, this.isAtStart());
    player.tick(dt);
    movers?.afterTick(player, tickRate);
    // It was the booster that went so far.
    if (movers?.isBoosted === true) this.jumps.cancel();
    this.startRules.afterTick(player, dt, this.isAtStart(), this.currentRoom.definition.prespeed);
    const landed = this.jumps.afterTick(player);
    if (landed) this.scoreJump();
    this.followPlayer();
  }

  /** Only the physics of a tick, without clock, zones and falls. For a search that puts a player back. */
  tickBody(dt: number): void {
    const { player, movers } = this;
    const tickRate = Math.round(1 / dt);
    movers?.beforeTick(player, Math.round(player.time * tickRate), tickRate);
    player.tick(dt);
  }

  private scoreJump(): void {
    const { score, id } = this.currentRoom.definition;
    const { distance, level } = this.jumps.state;
    if (score !== 'distance' || !level || distance < MIN_JUMP_DISTANCE) return;
    this.events.onScore?.({ roomId: id, value: distance, teleports: 0, falls: 0 });
  }

  /** Rooms, zones, clock and falls, from where the player now is. */
  private followPlayer(): void {
    const { origin } = this.player;
    // First of all, so that no way out of this function loses a tick.
    this.moveClock();
    if (!isAbove(this.currentRoom.bounds, origin)) {
      this.fall('fell');
      return;
    }
    if (this.takePortal()) return;
    if (origin.y < this.lowest()) {
      this.fall('fell');
      return;
    }
    if (this.isTouching('reset')) {
      this.fall('zone');
      return;
    }
    if (!this.reachStage()) {
      this.fall('fell');
      return;
    }
    this.updateRun();
  }

  /** Starts the clock on leaving the start, and counts this tick. */
  private moveClock(): void {
    const { run } = this;
    if (run.phase === 'armed' && !this.isTouching('start')) {
      run.phase = 'running';
      // One from an earlier run would skip part of this one.
      if (this.checkpoint?.inStart === false) this.checkpoint = null;
      this.parkedRun = null;
    }
    if (run.phase === 'running') run.ticks++;
    if (this.parkedRun !== null) this.parkedRun.ticks++;
  }

  /** Back to the start of the stage, or of the room when there is no run in one. */
  private fall(reason: ResetReason): void {
    const { run } = this;
    const stage = this.currentRoom.stages[run.stage - 1];
    if (stage === undefined || run.phase !== 'running') {
      this.reset(reason);
      return;
    }
    this.placeAt(stage.spawn);
    this.jumps.cancel();
    run.falls++;
    this.events.onReset?.(this.currentRoom, reason);
  }

  private lowest(): number {
    const { definition, stages } = this.currentRoom;
    const { phase, stage } = this.run;
    if (stages.length === 0 || (phase !== 'running' && phase !== 'armed')) return definition.killY;
    return stage === 0 ? (definition.lowest ?? definition.killY) : (stages[stage - 1]?.lowest ?? definition.killY);
  }

  /** False when the player got to a later stage without going through this one's trigger. */
  private reachStage(): boolean {
    const { run } = this;
    if (run.phase !== 'running') return true;
    const touched = this.currentRoom.stages.findLastIndex(({ zone }) => this.isInside(zone)) + 1;
    if (touched > run.stage + 1) return false;
    if (touched > run.stage) {
      run.stage = touched;
      run.splits = [...run.splits, run.ticks];
      this.events.onStage?.(touched, this.seconds);
      const stage = this.currentRoom.stages[touched - 1];
      if (stage?.isWarp === true) this.warp(stage.spawn);
    }
    return true;
  }

  /** Out of a gate, the way its spawn looks, no faster than out of the start zone. */
  private warp(spawn: Required<Spawn>): void {
    const { player, currentRoom } = this;
    const speed = Math.min(player.horizontalSpeed, currentRoom.definition.prespeed ?? Infinity);
    this.placeAt(spawn);
    const yaw = (spawn.yaw * Math.PI) / HALF_TURN;
    Object.assign(player.velocity, { x: -sin(yaw) * speed, z: -cos(yaw) * speed });
    this.jumps.cancel();
  }

  private isAtStart(): boolean {
    return this.currentRoom.definition.score === 'time' && this.isTouching('start');
  }

  /** The start and the finish. */
  private updateRun(): void {
    const { run } = this;
    if (run.phase === 'finished' || !this.hasClock) return;
    if (this.isTouching('start')) {
      this.parkRun();
      this.arm();
      return;
    }
    if (run.phase !== 'running') return;
    if (!this.isTouching('finish') || run.stage < this.currentRoom.stages.length) return;
    run.phase = 'finished';
    const { score, id } = this.currentRoom.definition;
    if (score !== 'time') return;
    const { teleports, falls } = run;
    this.events.onScore?.({ roomId: id, value: this.seconds, teleports, falls });
  }

  private arm(): void {
    Object.assign(this.run, { phase: 'armed', ...NEW_RUN } satisfies RunState);
  }

  /** In the start zone, before the clock goes back to zero. A run with a checkpoint may still go on. */
  private parkRun(): void {
    const { run: { phase, ...gathered }, checkpoint } = this;
    if (phase !== 'running') return;
    if (checkpoint === null || checkpoint.inStart) return;
    this.parkedRun = gathered;
  }

  /** Does the player's hull overlap a zone of this kind in the current room? */
  private isTouching(kind: ZoneKind): boolean {
    return this.currentRoom.zones[kind].some((zone) => this.isInside(zone));
  }

  private isInside({ min, max }: Box): boolean {
    const { origin } = this.player;
    // Most zones are far away. The hull is asked for only near one, because that costs more.
    if (origin.x + HULL_HALF_WIDTH <= min[0] || origin.x - HULL_HALF_WIDTH >= max[0]) return false;
    if (origin.z + HULL_HALF_WIDTH <= min[2] || origin.z - HULL_HALF_WIDTH >= max[2]) return false;
    const { mins, maxs } = this.player;
    return (
      origin.y + maxs.y > min[1] &&
      origin.y + mins.y < max[1] &&
      origin.z + maxs.z > min[2] &&
      origin.z + mins.z < max[2]
    );
  }

  private newPlayer(): PlayerController {
    const { world, spawn } = this.currentRoom;
    return new PlayerController(this.movers?.world ?? world, this.settings, vec3(...spawn.at));
  }

  private changeRoom(room: BuiltRoom): void {
    if (room === this.currentRoom) return;
    this.currentRoom = room;
    this.movers = moversOf(room);
    const { input } = this.currentPlayer;
    this.currentPlayer = this.newPlayer();
    // Whoever walks through a portal still holds the same keys.
    Object.assign(this.currentPlayer.input, input);
    applyMovement(this.settings, this.movement);
    this.forgetRun();
    this.events.onRoomChange?.(room);
  }

  private moveToSpawn(): void {
    this.placeAt(this.currentRoom.spawn, true);
    // The physics compares times, which rounds differently later on. From zero, a run repeats exactly.
    this.player.time = 0;
    // A jump key held through a restart counts as pressed again, as it does for a new player.
    this.player.oldJump = false;
    this.forgetRun();
  }

  private placeAt({ at: [x, y, z], yaw, pitch }: Required<Spawn>, isSpawn = false): void {
    this.placePlayer([x, y + SPAWN_LIFT, z], yaw, pitch, isSpawn);
  }

  /**
   * respawn() clears the movement state but always goes to the constructor's
   * spawn, so the position is written after it. Both ends of the frame
   * interpolation move too, or the view would sweep across the map.
   */
  private placePlayer([x, y, z]: Point, yaw: number, pitch: number, isSpawn = false): void {
    const { player } = this;
    this.startRules.place();
    player.respawn();
    for (const target of [player.origin, player.prevPos, player.currPos]) {
      set(target, x, y, z);
    }
    player.prevEye = player.eyeHeight;
    player.currEye = player.eyeHeight;
    player.landPunch = 0;
    player.yaw = yaw;
    player.pitch = pitch;
    resetKztPrestrafe(player.kztPrestrafe, yaw);
    resetSimpleKz(player.simpleKz, yaw);
    this.events.onPlace?.({ yaw, pitch, isSpawn });
  }

  private forgetRun(): void {
    this.jumps.cancel();
    this.checkpoint = null;
    this.parkedRun = null;
    Object.assign(this.run, { phase: 'idle', ...NEW_RUN } satisfies RunState);
  }
}
