import type { BuiltRoom } from '../map/map.types';
import { playReplay } from '../replay/play-replay';
import { decodeReplay, encodeReplay } from '../replay/replay-codec';
import type { PlayResult, Replay } from '../replay/replay.types';
import { ReplayStore } from '../storage/replay-store';

/** A run together with its text for links and files, and what playing it gave. */
export interface KeptRun {
  readonly replay: Replay;
  readonly text: string;
  readonly result: PlayResult;
}

export interface Runs {
  /** The fastest one with the settings of the map. */
  readonly best: KeptRun | null;
  /** The last one that was finished since the page was opened. */
  readonly last: KeptRun | null;
}

export const NO_RUNS: Runs = { best: null, last: null };

/** Reads and checks a replay for this room. Throws a ReplayError when it can not be played here. */
export async function readRun(room: BuiltRoom, hash: string, text: string): Promise<KeptRun> {
  const replay = await decodeReplay(text);
  return { replay, text, result: playReplay(room, replay, { hash }) };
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

  /** Gets the best run out of storage, once. */
  async load(room: BuiltRoom, hash: string): Promise<void> {
    if (!this.runs.has(hash)) await this.look(room, hash);
  }

  /** Takes the run in storage when it is better than the one here. One that does not reach the finish is thrown away. */
  private async look(room: BuiltRoom, hash: string): Promise<void> {
    for (;;) {
      const text = this.store.read(hash);
      if (text === null || text === this.of(hash).best?.text) return;
      const stored = await readRun(room, hash, text).catch(() => null);
      // Another page may have put a new one there in the meantime.
      if (text !== this.store.read(hash)) continue;
      if (stored?.result.finished !== true || stored.replay.header.movement !== undefined) {
        this.store.remove(hash);
        return;
      }
      const { best, last } = this.of(hash);
      if (best === null || best.result.seconds > stored.result.seconds) this.runs.set(hash, { best: stored, last });
      return;
    }
  }

  /** Keeps a run that was just finished. `isStored` is false when it is the best one and will be gone with the page. */
  async keep(room: BuiltRoom, replay: Replay): Promise<{ isStored: boolean }> {
    const { hash, movement } = replay.header;
    const text = await encodeReplay(replay);
    const run: KeptRun = { replay, text, result: playReplay(room, replay, { hash }) };
    // Another page with the same map may have stored a better one since.
    await this.look(room, hash);
    const { best } = this.of(hash);
    const isBest = movement === undefined && (best === null || run.result.seconds < best.result.seconds);
    this.runs.set(hash, { best: isBest ? run : best, last: run });
    return { isStored: !isBest || this.store.write(hash, text, Date.now()) };
  }
}
