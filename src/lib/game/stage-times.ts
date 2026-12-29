import type { BoardEntry } from '../../board/board-file';
import type { BuiltRoom } from '../map/map.types';
import type { PlayResult } from '../replay/replay.types';
import { tickRateOf } from '../room/tick-rate';
import type { RunState } from '../sandbox/sandbox.types';
import { keepStages, stagesOf } from '../storage/best-stages';
import type { BestStages, StageBests } from '../storage/best-stages';
import { kindOf } from './run-shelf';
import type { KeptRun, Runs } from './run-shelf';
import { RUN_KINDS } from './run-shelf.config';
import type { RunKind } from './run-shelf.config';
import { partsOf, pickAgainst, splitAt, tableOf } from './stage-compare';
import type { Against, Split, StageTable } from './stage-compare.types';

export interface StageTimesHost {
  readonly runsOf: (hash: string) => Runs;
  /** The run that is raced in this map, and whose it is. */
  readonly rivalIn: (hash: string) => { readonly login: string; readonly run: KeptRun } | null;
  /** The first one on a list of this map, or null as long as there is no board. */
  readonly leaderIn: (hash: string, kind: RunKind) => BoardEntry | null;
  /** Gets the run of that one and plays it without holding up the game. Null when that does not work. */
  readonly playLeader: (kind: RunKind, entry: BoardEntry) => Promise<PlayResult | null>;
  /** Now, as another page can have changed them. */
  readonly bests: () => BestStages;
  /** Puts them into storage. */
  readonly store: () => void;
}

/** Someone who plays. The hash is undefined when their times count for nothing, as with other movement settings. */
export interface StageRun {
  readonly room: BuiltRoom;
  readonly hash: string | undefined;
  readonly run: Readonly<RunState>;
}

function ownRun(list: RunKind, run: KeptRun | null): Against | null {
  return run === null ? null : { kind: 'best', list, login: null, ticks: run.result.ticks, stages: run.result.stages };
}

/** How far ahead or behind a player is at each stage, and their best time for each of them. */
export class StageTimes {
  private readonly host: StageTimesHost;
  /** The stages of records by map, list, person and time. Null for one that is on its way, or can not be had. */
  private readonly records = new Map<string, readonly number[] | null>();
  /** The map that records were last asked for in. */
  private map: string | null = null;
  /** The best parts when this run came to its first stage. */
  private before: Readonly<Record<RunKind, StageBests>> | null = null;

  constructor(host: StageTimesHost) {
    this.host = host;
  }

  /** Call once a frame. Gets the stages of the record in time, if that is what the player is compared with. */
  prepare({ room, hash, run }: StageRun): void {
    if (hash === undefined || room.stages.length === 0 || (run.phase !== 'armed' && run.phase !== 'running')) return;
    const kind = kindOf(run);
    if (this.map !== hash) {
      this.map = hash;
      // One that did not come gets another chance.
      for (const [key, stages] of this.records) if (stages === null) this.records.delete(key);
    }
    const { host } = this;
    if (host.rivalIn(hash) !== null || host.runsOf(hash)[kind] !== null) return;
    const leader = host.leaderIn(hash, kind);
    if (leader === null) return;
    const key = this.keyOf(hash, kind, leader);
    if (this.records.has(key)) return;
    this.records.set(key, null);
    void host.playLeader(kind, leader).then((result) => {
      if (result === null) return;
      this.records.set(key, result.stages);
    });
  }

  /** The player got to a stage. */
  reach(player: StageRun): Split {
    const { room, hash, run } = player;
    if (run.stage === 1) this.remember(player);
    if (hash !== undefined) {
      const parts = partsOf(run.splits.slice(0, -1), run.ticks);
      this.keep(hash, kindOf(run), Array.from({ length: room.stages.length + 1 }, (_, index) => parts[index] ?? null));
    }
    return splitAt(run.stage, run.ticks, tickRateOf(room.definition), this.against(player));
  }

  /** The player finished. Call before the run is kept as a best one. The table is null in a map without stages. */
  finish(player: StageRun): { readonly split: Split; readonly table: StageTable | null } {
    const { room, hash, run } = player;
    const against = this.against(player);
    const tickRate = tickRateOf(room.definition);
    const split = splitAt(null, run.ticks, tickRate, against);
    if (room.stages.length === 0) return { split, table: null };
    const kind = kindOf(run);
    if (this.before === null) this.remember(player);
    const table = tableOf({ ticks: run.ticks, stages: run.splits }, tickRate, against, this.before?.[kind] ?? []);
    this.before = null;
    if (hash !== undefined) this.keep(hash, kind, partsOf(run.splits, run.ticks));
    return { split, table };
  }

  /** The parts of the best runs, which can be from before this was kept, or from another page. */
  learn({ stages }: BuiltRoom, hash: string): void {
    if (stages.length === 0) return;
    const runs = this.host.runsOf(hash);
    for (const kind of RUN_KINDS) {
      const run = runs[kind];
      if (run !== null) this.keep(hash, kind, partsOf(run.result.stages, run.result.ticks));
    }
  }

  private against({ hash, run }: StageRun): Against | null {
    if (hash === undefined) return null;
    const list = kindOf(run);
    const rival = this.host.rivalIn(hash);
    const leader = this.host.leaderIn(hash, list);
    return pickAgainst({
      rival: rival === null ? null : { kind: 'rival', list: kindOf(rival.run.result), login: rival.login, ticks: rival.run.result.ticks, stages: rival.run.result.stages },
      best: ownRun(list, this.host.runsOf(hash)[list]),
      record: leader === null ? null : { kind: 'record', list, login: leader.user.login, ticks: leader.ticks, stages: this.records.get(this.keyOf(hash, list, leader)) ?? null },
    });
  }

  private remember({ room, hash }: StageRun): void {
    const parts = room.stages.length + 1;
    const { pro, tp } = this.host.bests();
    this.before = hash === undefined ? null : { pro: stagesOf(pro, hash, parts), tp: stagesOf(tp, hash, parts) };
  }

  private keep(hash: string, kind: RunKind, times: StageBests): void {
    if (keepStages(this.host.bests()[kind], hash, times)) this.host.store();
  }

  private keyOf(hash: string, kind: RunKind, { user, ticks }: BoardEntry): string {
    return `${hash} ${kind} ${user.id} ${ticks}`;
  }
}
