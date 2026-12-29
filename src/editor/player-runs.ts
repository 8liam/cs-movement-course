import type { FinishedRun, PlayerRuns } from '../lib/editor/person-check.types';
import { RunShelf, fastestOf, timesOf } from '../lib/game/run-shelf';
import type { BuiltRoom } from '../lib/map/map.types';
import type { Replay } from '../lib/replay/replay.types';
import { loadSaved, settleBest, storeSaved } from '../lib/storage/storage';

/** The runs that the game keeps, so what was finished there counts here, and the other way round. */
export class EditorRuns implements PlayerRuns {
  private readonly shelf: RunShelf;

  constructor(shelf = new RunShelf()) {
    this.shelf = shelf;
  }

  async load(room: BuiltRoom, hash: string): Promise<FinishedRun | null> {
    await this.shelf.load(room, hash);
    this.settle(room, hash);
    const best = fastestOf(this.shelf.of(hash));
    return best === null ? null : { text: best.text, seconds: best.result.seconds };
  }

  /** Keeps a run that was finished while trying the map. */
  async keep(room: BuiltRoom, replay: Replay): Promise<void> {
    const { hash } = replay.header;
    await this.shelf.keep(room, replay);
    this.settle(room, hash);
  }

  /** The game shows these times, and it may not be open. */
  private settle({ definition }: BuiltRoom, hash: string): void {
    const saved = loadSaved();
    if (settleBest(saved, hash, definition.score, timesOf(this.shelf.of(hash)))) storeSaved(saved);
  }
}
