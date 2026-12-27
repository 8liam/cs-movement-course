import type { FinishedRun, PlayerRuns } from '../lib/editor/person-check.types';
import { RunShelf } from '../lib/game/run-shelf';
import type { BuiltRoom } from '../lib/map/map.types';
import type { Replay } from '../lib/replay/replay.types';
import { keepBest, loadSaved, storeSaved } from '../lib/storage/storage';

/** The runs that the game keeps, so what was finished there counts here, and the other way round. */
export class EditorRuns implements PlayerRuns {
  private readonly shelf: RunShelf;

  constructor(shelf = new RunShelf()) {
    this.shelf = shelf;
  }

  async load(room: BuiltRoom, hash: string): Promise<FinishedRun | null> {
    await this.shelf.load(room, hash);
    const { best } = this.shelf.of(hash);
    return best === null ? null : { text: best.text, seconds: best.result.seconds };
  }

  /** Keeps a run that was finished while trying the map. */
  async keep(room: BuiltRoom, replay: Replay): Promise<void> {
    const { hash } = replay.header;
    await this.shelf.keep(room, replay);
    const { last } = this.shelf.of(hash);
    if (last === null) return;
    const saved = loadSaved();
    const { seconds: value, teleports } = last.result;
    if (keepBest(saved, hash, room.definition.score, { value, teleports })) storeSaved(saved);
  }
}
