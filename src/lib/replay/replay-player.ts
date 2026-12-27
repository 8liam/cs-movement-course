import type { BuiltRoom } from '../map/map.types';
import type { Sandbox } from '../sandbox/sandbox';
import type { SandboxEvents } from '../sandbox/sandbox.types';
import type { Replay } from './replay.types';
import { RunDriver } from './run-driver';

/**
 * Plays a replay tick by tick in a sandbox of its own, with the room and nothing
 * beside it. All it ever gives the sandbox are keys and turns.
 */
export class ReplayPlayer {
  readonly replay: Replay;
  private readonly driver: RunDriver;
  private played = 0;
  private fromYaw = 0;
  private fromPitch = 0;

  constructor(room: BuiltRoom, replay: Replay, events: SandboxEvents = {}) {
    this.replay = replay;
    this.driver = new RunDriver({
      map: { rooms: [room] },
      unit: replay.header.unit,
      tickRate: replay.header.tickRate,
      events: {
        ...events,
        onPlace: (placement) => {
          // A jump of the view is not a turn, so there is nothing between the two.
          this.fromYaw = placement.yaw;
          this.fromPitch = placement.pitch;
          events.onPlace?.(placement);
        },
      },
    });
    if (replay.header.movement !== undefined) this.sandbox.overrideMovement(replay.header.movement);
    this.fromYaw = this.sandbox.player.yaw;
    this.fromPitch = this.sandbox.player.pitch;
  }

  get sandbox(): Sandbox {
    return this.driver.sandbox;
  }

  /** Ticks played so far. */
  get ticks(): number {
    return this.played;
  }

  /** At the finish, or out of ticks. */
  get isOver(): boolean {
    return this.sandbox.run.phase === 'finished' || this.played >= this.replay.header.ticks;
  }

  /** Plays one tick. False when it was over already. */
  step(): boolean {
    if (this.isOver) return false;
    const { keys, yaw, pitch } = this.replay;
    const { player } = this.sandbox;
    this.fromYaw = player.yaw;
    this.fromPitch = player.pitch;
    this.driver.turn(yaw[this.played] ?? 0, pitch[this.played] ?? 0);
    this.driver.view.takeTurn();
    this.driver.step(keys[this.played] ?? 0);
    this.played++;
    return true;
  }

  /** The view between the last two ticks, 0 to 1. A hand turns between ticks too, so steps would look jerky. */
  viewAt(alpha: number): { yaw: number; pitch: number } {
    const { yaw, pitch } = this.sandbox.player;
    return { yaw: this.fromYaw + (yaw - this.fromYaw) * alpha, pitch: this.fromPitch + (pitch - this.fromPitch) * alpha };
  }
}
