import type { Point } from '../geometry/geometry.types';
import type { BuiltRoom } from '../map/map.types';
import type { Footing } from '../movers/movers';
import type { RoomId } from '../room/room.types';

/**
 * idle: walked in past the start, no clock.
 * armed: inside the start zone.
 * running: the clock is on.
 * finished: `ticks` holds the final time. Only the spawn leads out of this one.
 */
export type RunPhase = 'idle' | 'armed' | 'running' | 'finished';

/** One live object, updated in place every tick. */
export interface RunState {
  phase: RunPhase;
  /**
   * The clock, and the only one there is. The tick that leaves the start counts,
   * so does the one that finishes, and every tick between them counts once.
   */
  ticks: number;
  /** Trips back to a checkpoint in this run. */
  teleports: number;
  /** Stages reached, in a room that has them. */
  stage: number;
  /** Falls back to the start of a stage in this run. */
  falls: number;
  /** The clock at which each stage was reached. A new list each time, so an old one never changes. */
  splits: readonly number[];
}

/** A spot to go back to. */
export interface Checkpoint {
  readonly at: Point;
  readonly yaw: number;
  readonly pitch: number;
  readonly ducked: boolean;
  /** Set inside the start zone, so it belongs to the run that starts there. */
  readonly inStart: boolean;
  /** On a platform it goes where that goes. */
  readonly footing: Footing | null;
}

/** The last completed jump. Updated in place. */
export interface JumpState {
  /** Goes up by one with every takeoff and never resets. */
  takeoffs: number;
  takeoffSpeed: number;
  /** Goes up by one with every landing and never resets. */
  landings: number;
  distance: number;
  /** True when it landed at takeoff height, so the distance is a fair score. */
  level: boolean;
}

export type ResetReason = 'fell' | 'zone' | 'player' | 'teleport' | 'portal';

/** The player was put somewhere, looking this way. */
export interface Placement {
  readonly yaw: number;
  readonly pitch: number;
  /** On the spawn of the room, where every run begins. */
  readonly isSpawn: boolean;
}

export interface ScoreEvent {
  readonly roomId: RoomId;
  /** Seconds, or units in a distance room. */
  readonly value: number;
  readonly teleports: number;
  readonly falls: number;
}

export interface SandboxEvents {
  /** The only times the game itself turns the view. */
  onPlace?: (placement: Placement) => void;
  onRoomChange?: (room: BuiltRoom) => void;
  onReset?: (room: BuiltRoom, reason: ResetReason) => void;
  /** A run got to the next stage, with this tick on the clock. */
  onStage?: (stage: number, seconds: number) => void;
  /** A run ended, or in a distance room a level jump landed. */
  onScore?: (score: ScoreEvent) => void;
}
