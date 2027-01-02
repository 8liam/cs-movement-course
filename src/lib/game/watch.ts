import { FixedLoop } from '../loop/fixed-loop';
import type { BuiltRoom } from '../map/map.types';
import type { View } from '../render/stage.types';
import { ReplayPlayer } from '../replay/replay-player';
import type { Sandbox } from '../sandbox/sandbox';
import type { SandboxEvents } from '../sandbox/sandbox.types';
import { aimView } from './aim-view';
import type { KeptRun } from './run-shelf';
import { perSecond } from '../room/tick-rate';

export interface WatchEvents extends SandboxEvents {
  /** The run came to its finish, or to the end of its keys. */
  onEnd?: () => void;
  /** Around every tick. */
  beforeTick?: (sandbox: Sandbox) => void;
  afterTick?: (sandbox: Sandbox) => void;
}

/** Someone looks at a run through the eyes of its player. The sandbox of the game stands still meanwhile. */
export class Watch {
  readonly run: KeptRun;
  private readonly room: BuiltRoom;
  private readonly events: WatchEvents;
  private readonly loop = new FixedLoop();
  private player: ReplayPlayer;

  constructor(room: BuiltRoom, run: KeptRun, events: WatchEvents) {
    this.room = room;
    this.run = run;
    this.events = events;
    this.player = new ReplayPlayer(room, run.replay, events);
  }

  get sandbox(): Sandbox {
    return this.player.sandbox;
  }

  restart(): void {
    this.loop.reset();
    this.player = new ReplayPlayer(this.room, this.run.replay, this.events);
  }

  /** Plays on for a frame and points the camera. */
  draw(view: View, elapsed: number, fov: number): void {
    const { player } = this;
    const between = this.loop.advance(elapsed, perSecond(player.replay.header.tickRate), () => {
      if (player.isOver) return;
      this.events.beforeTick?.(player.sandbox);
      player.step();
      this.events.afterTick?.(player.sandbox);
      if (player.isOver) this.events.onEnd?.();
    });
    const alpha = player.isOver ? 1 : between;
    player.sandbox.settings.fov = fov;
    aimView(view, player.sandbox, alpha);
    Object.assign(view, player.viewAt(alpha));
  }
}
