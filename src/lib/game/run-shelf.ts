import type { BuiltRoom } from '../map/map.types';
import { playReplay } from '../replay/play-replay';
import { decodeReplay, encodeReplay } from '../replay/replay-codec';
import type { PlayResult, Replay } from '../replay/replay.types';
import { tickRateOf } from '../room/tick-rate';
import { ReplayStore } from '../storage/replay-store';
import { RUN_KINDS } from './run-shelf.config';
import type { RunKind } from './run-shelf.config';

/** A run together with its text for links and files, and what playing it gave. */
export interface KeptRun {
  readonly replay: Replay;
  readonly text: string;
  readonly result: PlayResult;
}

export interface Runs {
  /** The fastest one without a teleport, with the settings of the map. */
  readonly pro: KeptRun | null;
  /** The fastest one with teleports. */
  readonly tp: KeptRun | null;
  /** The last one that was finished since the page was opened. */
  readonly last: KeptRun | null;
}

export const NO_RUNS: Runs = { pro: null, tp: null, last: null };

export function kindOf({ teleports }: Pick<PlayResult, 'teleports'>): RunKind {
  return teleports === 0 ? 'pro' : 'tp';
}

function isFaster(run: KeptRun, than: KeptRun | null): boolean {
  return than === null || run.result.seconds < than.result.seconds;
}

/** In seconds, as a room shows them. */
export function timesOf({ pro, tp }: Runs): { readonly pro: number | undefined; readonly tp: number | undefined } {
  return { pro: pro?.result.seconds, tp: tp?.result.seconds };
}

/** The fastest of all, for watching and as a ghost. */
export function fastestOf({ pro, tp }: Runs): KeptRun | null {
  return tp !== null && isFaster(tp, pro) ? tp : pro;
}

/** Reads and checks a replay for this room. Throws a ReplayError when it can not be played here. */
export async function readRun(room: BuiltRoom, hash: string, text: string): Promise<KeptRun> {
  const replay = await decodeReplay(text);
  return { replay, text, result: playReplay(room, replay, { hash }) };
}

/** Before 0.5.0 there was one place for both kinds, under the hash alone. Nothing is written there any more. */
function keyOf(hash: string, kind: RunKind): string {
  return `${hash}.${kind}`;
}

/** The runs of each map, by its hash. The best ones outlive the page. */
export class RunShelf {
  private readonly store: ReplayStore;
  private readonly runs = new Map<string, Runs>();

  constructor(store = new ReplayStore()) {
    this.store = store;
  }

  of(hash: string | undefined): Runs {
    return (hash === undefined ? undefined : this.runs.get(hash)) ?? NO_RUNS;
  }

  /** Gets the best runs out of storage, once. */
  async load(room: BuiltRoom, hash: string): Promise<void> {
    if (!this.runs.has(hash)) await this.look(room, hash);
  }

  /** Takes the runs in storage that are better than those here. What can not be used is thrown away. */
  private async look(room: BuiltRoom, hash: string): Promise<void> {
    await Promise.all([hash, ...RUN_KINDS.map((kind) => keyOf(hash, kind))].map((key) => this.lookAt(room, hash, key)));
    // One from the old place moves to its own.
    if (this.store.read(hash) === null) return;
    for (const kind of RUN_KINDS) this.write(hash, kind);
    this.store.remove(hash);
  }

  private async lookAt(room: BuiltRoom, hash: string, key: string): Promise<void> {
    for (;;) {
      const text = this.store.read(key);
      if (text === null || RUN_KINDS.some((kind) => this.of(hash)[kind]?.text === text)) return;
      // oxlint-disable-next-line no-await-in-loop
      const stored = await readRun(room, hash, text).catch(() => null);
      // Another page may have put a new one there in the meantime.
      if (text !== this.store.read(key)) continue;
      const isGood = stored?.result.finished === true && stored.replay.header.movement === undefined;
      // Before 0.5.0 players chose the tick rate.
      if (isGood && stored.replay.header.tickRate === tickRateOf(room.definition)) this.take(hash, stored);
      else this.store.remove(key);
      return;
    }
  }

  /** True when it is the best of its kind now. */
  private take(hash: string, run: KeptRun): boolean {
    const kind = kindOf(run.result);
    const isBest = isFaster(run, this.of(hash)[kind]);
    if (isBest) this.runs.set(hash, { ...this.of(hash), [kind]: run });
    return isBest;
  }

  /** Puts the best run of a kind into storage, unless it is there. False when it will be gone with the page. */
  private write(hash: string, kind: RunKind): boolean {
    const best = this.of(hash)[kind];
    const key = keyOf(hash, kind);
    return best === null || this.store.read(key) === best.text || this.store.write(key, best.text, Date.now());
  }

  /**
   * Keeps a run that was just finished and gives it back. `isStored` is false when it is the best of its kind and
   * will be gone with the page.
   */
  async keep(room: BuiltRoom, replay: Replay): Promise<{ readonly run: KeptRun; readonly isStored: boolean }> {
    const { hash, movement } = replay.header;
    const text = await encodeReplay(replay);
    const run: KeptRun = { replay, text, result: playReplay(room, replay, { hash }) };
    // Another page with the same map may have stored a better one since.
    await this.look(room, hash);
    const isBest = movement === undefined && this.take(hash, run);
    this.runs.set(hash, { ...this.of(hash), last: run });
    const isThere = this.write(hash, kindOf(run.result));
    return { run, isStored: !isBest || isThere };
  }
}
