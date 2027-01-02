import type { PlayerController } from '@unsurf/cs-movement';
import { ViewAngles } from '../input/view-angles';
import type { SandboxMap } from '../map/map.types';
import type { TickRate } from '../room/room.types';
import { perSecond, tickRateOf } from '../room/tick-rate';
import { Sandbox } from '../sandbox/sandbox';
import type { SandboxEvents } from '../sandbox/sandbox.types';
import { CHECKPOINT_BIT, KEY_BITS, TELEPORT_BIT } from './replay.config';

export interface DriverEvents extends SandboxEvents {
  /** The checkpoint key was used. False when none could be set. */
  onCheckpoint?: (worked: boolean) => void;
  /** The teleport key was used. False when there was no checkpoint, or a platform in its place. */
  onTeleport?: (worked: boolean) => void;
}

export interface DriverOptions {
  readonly map: SandboxMap;
  /** Degrees for one count of the mouse. */
  readonly unit: number;
  /** Of a replay. Without it every room is played at its own rate. */
  readonly tickRate?: TickRate;
  readonly events?: DriverEvents;
}

const KEYS = ['forward', 'back', 'left', 'right', 'jump', 'duck', 'walk'] as const satisfies readonly (keyof typeof KEY_BITS)[];

/** The keys a player holds, as bits. */
export function heldKeys({ input }: PlayerController): number {
  let held = 0;
  for (const key of KEYS) if (input[key]) held |= KEY_BITS[key];
  return held;
}

/**
 * The one way into a sandbox, for hands and for replays alike: a view in counts,
 * and keys as bits. That both go through here is what makes a replay exact.
 */
export class RunDriver {
  readonly view: ViewAngles;
  readonly sandbox: Sandbox;
  private readonly events: DriverEvents;
  private readonly fixedRate: TickRate | undefined;

  constructor({ map, unit, tickRate, events = {} }: DriverOptions) {
    this.view = new ViewAngles(unit);
    this.events = events;
    this.fixedRate = tickRate;
    this.sandbox = new Sandbox(map, {
      ...events,
      onRoomChange: (room) => {
        this.sandbox.settings.tickRate = perSecond(this.tickRate);
        events.onRoomChange?.(room);
      },
      onPlace: (placement) => {
        this.view.rebase(placement.yaw, placement.pitch);
        events.onPlace?.(placement);
      },
    });
    this.sandbox.settings.tickRate = perSecond(this.tickRate);
  }

  get tickRate(): TickRate {
    return this.fixedRate ?? tickRateOf(this.sandbox.room.definition);
  }

  /** Another sensitivity: puts the player back on the spawn, since a run has one. */
  setUnit(unit: number): void {
    this.view.setUnit(unit);
    this.sandbox.reset('player');
  }

  /** Turns the view, at any time between ticks. */
  turn(yaw: number, pitch: number): void {
    this.view.turn(yaw, pitch);
    this.view.apply(this.sandbox.player);
  }

  /** One tick with these keys and the view as it is: checkpoint, teleport, physics. */
  step(keys: number): void {
    const { sandbox, events } = this;
    // Without this a replay could use checkpoints in a map that has none.
    if (sandbox.room.definition.checkpoints === true) {
      if ((keys & CHECKPOINT_BIT) !== 0) {
        const worked = sandbox.setCheckpoint();
        events.onCheckpoint?.(worked);
      }
      if ((keys & TELEPORT_BIT) !== 0) {
        const worked = sandbox.teleport();
        events.onTeleport?.(worked);
      }
    }
    const { input } = sandbox.player;
    for (const key of KEYS) input[key] = (keys & KEY_BITS[key]) !== 0;
    sandbox.tick(1 / sandbox.settings.tickRate);
  }
}
