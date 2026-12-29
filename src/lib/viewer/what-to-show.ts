import type { Board, BoardEntry } from '../../board/board-file';
import { listIdOf } from '../../board/board-file';
import { RUN_IN_ADDRESS } from '../game/game.config';
import type { RunKind } from '../game/run-shelf.config';
import { RUN_KINDS } from '../game/run-shelf.config';
import type { TickRate } from '../room/room.types';

/** run: the one in the address. map: that one. list: the person picks one of several. */
export type Start = { readonly kind: 'run'; readonly text: string } | { readonly kind: 'map'; readonly id: string } | { readonly kind: 'list' };

/** What an address asks for. `ids` are the maps that are there. */
export function startFor(hash: string, ids: readonly string[]): Start {
  const address = hash.replace(/^#/, '');
  if (address.startsWith(RUN_IN_ADDRESS)) return { kind: 'run', text: address.slice(RUN_IN_ADDRESS.length) };
  const [only, another] = ids;
  const id = ids.includes(address) ? address : another === undefined ? only : undefined;
  return id === undefined ? { kind: 'list' } : { kind: 'map', id };
}

/** One run of a board, with its list and place. */
export interface Ranked {
  readonly kind: RunKind;
  readonly place: number;
  readonly entry: BoardEntry;
}

export function rankedIn(board: Board, tickRate: TickRate, kind: RunKind): readonly Ranked[] {
  return board.lists[listIdOf(tickRate, kind)].runs.map((entry, index) => ({ kind, place: index + 1, entry }));
}

/** The record of a map: the best run without a teleport, or else the best one with some. Null while nobody finished it. */
export function recordOf(board: Board, tickRate: TickRate): Ranked | null {
  for (const kind of RUN_KINDS) {
    const [first] = rankedIn(board, tickRate, kind);
    if (first !== undefined) return first;
  }
  return null;
}

/**
 * The address that shows a map, or a run in it. A run of several minutes is longer than some apps send, and then
 * the address of its map has to do.
 */
export function linkTo(page: string, map: string, run: string | null, longest: number): string {
  const whole = run === null ? null : `${page}#${RUN_IN_ADDRESS}${run}`;
  return whole !== null && whole.length <= longest ? whole : `${page}#${map}`;
}
