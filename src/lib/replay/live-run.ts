import { DEGREES_PER_COUNT } from '../input/view-angles.config';
import type { BuiltRoom, SandboxMap } from '../map/map.types';
import type { MovementSettings } from '../room/room.types';
import type { Sandbox } from '../sandbox/sandbox';
import type { ScoreEvent } from '../sandbox/sandbox.types';
import { CHECKPOINT_BIT, TELEPORT_BIT } from './replay.config';
import type { Replay } from './replay.types';
import { RunDriver, heldKeys } from './run-driver';
import type { DriverEvents } from './run-driver';
import { RunRecorder } from './run-recorder';

export interface LiveEvents extends DriverEvents {
  /** A run reached the finish, and this is it. Comes right after `onScore`, and no timed score comes without it. */
  onReplay?: (replay: Replay) => void;
  /** A run reached the finish and can not be kept: it was too long, or its room has no hash. It is no score. */
  onUnkept?: (score: ScoreEvent) => void;
  /** The run passed the limit of a replay. The clock goes on. */
  onTooLong?: () => void;
}

/** What belongs to the hands of a player and not to a map. */
export interface Hands {
  readonly sensitivity: number;
  readonly tickRate: 64 | 128;
}

export interface LiveOptions {
  readonly map: SandboxMap;
  readonly hands: Hands;
  /** Undefined for a room without one: its runs are not kept. */
  readonly hashOf: (room: BuiltRoom) => string | undefined;
  readonly events?: LiveEvents;
}

function unitOf({ sensitivity }: Hands): number {
  return sensitivity * DEGREES_PER_COUNT;
}

/** A person playing, with every run recorded. Write the keys to `sandbox.player.input` before each tick. */
export class LiveRun {
  private readonly driver: RunDriver;
  private readonly recorder = new RunRecorder();
  private readonly hashOf: LiveOptions['hashOf'];
  private readonly events: LiveEvents;
  private hands: Hands;
  private movement: MovementSettings | null = null;
  /** Checkpoint and teleport presses that wait for a tick. Each tick takes one, so their order stays. */
  private commands: number[] = [];

  constructor({ map, hands, hashOf, events = {} }: LiveOptions) {
    this.hands = hands;
    this.hashOf = hashOf;
    this.events = events;
    this.driver = new RunDriver({
      map,
      unit: unitOf(hands),
      tickRate: hands.tickRate,
      events: {
        ...events,
        onPlace: (placement) => {
          if (placement.isSpawn) this.restart();
          events.onPlace?.(placement);
        },
        onScore: (score) => this.keep(score),
      },
    });
  }

  get sandbox(): Sandbox {
    return this.driver.sandbox;
  }

  /** Turns the view right away, between ticks as well. In counts of the mouse, left and up. */
  turn(yaw: number, pitch: number): void {
    this.driver.turn(yaw, pitch);
  }

  setCheckpoint(): void {
    this.command(CHECKPOINT_BIT);
  }

  teleport(): void {
    this.command(TELEPORT_BIT);
  }

  /** A map without checkpoints has no commands, so its replays have none either. */
  private command(bit: number): void {
    if (this.sandbox.room.definition.checkpoints === true) this.commands.push(bit);
  }

  /** Starts over when they are other hands. */
  setHands(hands: Hands): void {
    if (hands.sensitivity === this.hands.sensitivity && hands.tickRate === this.hands.tickRate) return;
    this.hands = hands;
    this.driver.setHands(unitOf(hands), hands.tickRate);
  }

  /** Movement settings for every room, or null for those of the room. Starts over. */
  setMovement(movement: MovementSettings | null): void {
    this.movement = movement;
    this.sandbox.overrideMovement(movement);
    this.sandbox.reset('player');
  }

  tick(): void {
    const keys = heldKeys(this.sandbox.player) | (this.commands.shift() ?? 0);
    if (!this.recorder.add(keys, this.driver.view.takeTurn())) this.events.onTooLong?.();
    this.driver.step(keys);
  }

  private restart(): void {
    this.commands = [];
    this.recorder.restart();
  }

  private keep(score: ScoreEvent): void {
    const { events } = this;
    if (this.sandbox.room.definition.score !== 'time') {
      events.onScore?.(score);
      return;
    }
    const replay = this.finish();
    if (replay === null) {
      events.onUnkept?.(score);
      return;
    }
    events.onScore?.(score);
    events.onReplay?.(replay);
  }

  private finish(): Replay | null {
    const { room } = this.sandbox;
    const hash = this.hashOf(room);
    if (hash === undefined) return null;
    return this.recorder.finish({
      map: room.definition.id,
      hash,
      tickRate: this.hands.tickRate,
      unit: unitOf(this.hands),
      ...(this.movement === null ? {} : { movement: this.movement }),
    });
  }
}
