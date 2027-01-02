import type { BuiltRoom } from '../map/map.types';
import { ReplayPlayer } from '../replay/replay-player';
import type { PlayResult, Replay } from '../replay/replay.types';
import type { Sandbox } from '../sandbox/sandbox';
import type { SandboxEvents } from '../sandbox/sandbox.types';
import { Snapshot } from './snapshot';
import { LEAD_SECONDS, SNAPSHOT_TICKS } from './viewer.config';
import { perSecond } from '../room/tick-rate';

/** What came of a run, like `playReplay` says it. */
export type TrackResult = Pick<PlayResult, 'finished' | 'ticks' | 'seconds' | 'teleports' | 'falls'>;

/**
 * A run that can be looked at from any tick on. The simulation plays it once to its end and leaves snapshots on the
 * way. A jump takes the last one before the tick and plays on from there, so what is seen is always the simulation.
 */
export class RunTrack {
  readonly room: BuiltRoom;
  readonly replay: Replay;
  private readonly player: ReplayPlayer;
  /** The first one is from before the first tick, and then one follows every SNAPSHOT_TICKS. */
  private readonly snapshots: Snapshot[] = [];
  private readonly fixed: ReadonlySet<unknown>;
  private readonly stageTicks: number[] = [];
  private firstTick = 0;
  private outcome: TrackResult | null = null;
  /** The events of a jump are old news. */
  private isQuiet = true;

  constructor(room: BuiltRoom, replay: Replay, events: SandboxEvents = {}) {
    this.room = room;
    this.replay = replay;
    this.player = new ReplayPlayer(room, replay, {
      onReset: (...told) => this.isQuiet || events.onReset?.(...told),
      onStage: (...told) => {
        if (this.outcome === null) this.stageTicks.push(this.player.ticks + 1);
        if (!this.isQuiet) events.onStage?.(...told);
      },
      onScore: (...told) => this.isQuiet || events.onScore?.(...told),
    });
    const { world, platforms, boosters } = room;
    // The room stands still, and so does what its platforms are made from. A world with platforms shares the lists of
    // the still one. The history of the physics is only for its messages, and is large.
    this.fixed = new Set<unknown>([
      room, world, world.solids, world.ladders, world.water, platforms, ...platforms, boosters, replay, this.player.sandbox.player['tickHistory'],
    ]);
    this.snapshots.push(this.take());
  }

  get sandbox(): Sandbox {
    return this.player.sandbox;
  }

  /** Ticks played so far. */
  get tick(): number {
    return this.player.ticks;
  }

  /** Null until `prepare` came to the end. */
  get result(): TrackResult | null {
    return this.outcome;
  }

  /** How much of the run is ready, from 0 to 1. */
  get readiness(): number {
    return this.outcome === null ? this.tick / Math.max(1, this.replay.header.ticks) : 1;
  }

  /** Where watching begins: a moment before the clock does. */
  get from(): number {
    return this.firstTick;
  }

  /** The last tick that there is. */
  get end(): number {
    return this.length;
  }

  private length = 0;

  /** The ticks at which the run got to its next stage. */
  get stages(): readonly number[] {
    return this.stageTicks;
  }

  get isOver(): boolean {
    return this.outcome !== null && this.tick >= this.length;
  }

  /** Plays up to so many ticks more, and once it is at the end goes to where watching begins. True when it is ready. */
  prepare(ticks: number): boolean {
    const { player } = this;
    for (let count = 0; this.outcome === null && count < ticks; count++) {
      if (!player.step()) this.finish();
      else if (player.ticks % SNAPSHOT_TICKS === 0) this.snapshots.push(this.take());
    }
    return this.outcome !== null;
  }

  /** Plays one tick. False when it was over already. */
  step(): boolean {
    if (this.isOver) return false;
    this.isQuiet = false;
    const isPlayed = this.player.step();
    this.isQuiet = true;
    return isPlayed;
  }

  /** Goes to the moment after so many ticks, forward or back. It is the same as playing up to there. */
  seek(tick: number): void {
    const { player } = this;
    const target = Math.min(this.outcome === null ? this.tick : this.length, Math.max(0, Math.round(tick)));
    // One tick is always played after a snapshot, so that whatever a tick puts into its place is there.
    const index = target === 0 ? 0 : Math.floor((target - 1) / SNAPSHOT_TICKS);
    const isNear = player.ticks <= target && player.ticks > index * SNAPSHOT_TICKS;
    if (!isNear) this.snapshots[index]?.restore();
    while (player.ticks < target && player.step());
  }

  /** The view between the last two ticks, 0 to 1. */
  viewAt(alpha: number): { yaw: number; pitch: number } {
    return this.player.viewAt(alpha);
  }

  private take(): Snapshot {
    return new Snapshot(this.player, this.fixed);
  }

  private finish(): void {
    const { sandbox, ticks: played } = this.player;
    const { phase, ticks, teleports, falls } = sandbox.run;
    this.length = played;
    this.outcome = { finished: phase === 'finished', ticks, seconds: sandbox.seconds, teleports, falls };
    const lead = ticks > 0 ? played - ticks : 0;
    this.firstTick = Math.max(0, Math.round(lead - LEAD_SECONDS * perSecond(this.replay.header.tickRate)));
    this.seek(this.firstTick);
  }
}
