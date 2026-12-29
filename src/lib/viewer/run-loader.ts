import type { Board } from '../../board/board-file';
import { listIdOf } from '../../board/board-file';
import type { BoardSource, SourceProblem } from '../../board/board-source';
import { isAsSaid } from '../game/leaderboard';
import type { BuiltRoom } from '../map/map.types';
import { checkBelongs } from '../replay/play-replay';
import { decodeReplay } from '../replay/replay-codec';
import type { Replay } from '../replay/replay.types';
import { tickRateOf } from '../room/tick-rate';
import type { RunTrack } from './run-track';
import { recordOf } from './what-to-show';
import type { Ranked } from './what-to-show';

/** off: this map has no board and never asked for one. Otherwise as the source says it. */
export type NoBoard = SourceProblem | 'off';
export type BoardAnswer = { readonly ok: true; readonly board: Board; readonly record: Ranked | null } | { readonly ok: false; readonly reason: NoBoard };

export interface LoadedRun {
  readonly replay: Replay;
  /** For a link. */
  readonly text: string;
  /** Whether playing it gave what the board says. Ask when the track is ready. */
  readonly isRight: (track: RunTrack) => boolean;
}

export async function askForBoard(source: BoardSource | null, room: BuiltRoom, hash: string | undefined, isFresh = false): Promise<BoardAnswer> {
  if (source === null || hash === undefined || room.definition.score !== 'time') return { ok: false, reason: 'off' };
  const found = await source.board(hash, isFresh);
  return found.ok ? { ok: true, board: found.value, record: recordOf(found.value, tickRateOf(room.definition)) } : found;
}

/** Gets a run of the board. Null when it can not be read. */
export async function loadRanked(source: BoardSource, room: BuiltRoom, hash: string, { kind, entry }: Ranked): Promise<LoadedRun | null> {
  const found = await source.run(hash, listIdOf(tickRateOf(room.definition), kind), entry.user.id);
  if (!found.ok) return null;
  const file = found.value;
  try {
    const replay = await decodeReplay(file.data);
    checkBelongs(replay, hash);
    return { replay, text: file.data, isRight: ({ result }) => result !== null && isAsSaid({ replay, result }, file) };
  } catch {
    return null;
  }
}
