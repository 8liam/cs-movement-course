import type { Board, BoardEntry } from '../../board/board-file';

/** Where a run would stand on a list. */
export interface Placing {
  /** From 1. Null for somewhere behind the runs that the list shows. */
  readonly place: number | null;
  /** The first one now, or null when nobody is there. */
  readonly leader: BoardEntry | null;
  /** The run that this person has on the list now. It goes when a faster one comes. */
  readonly own: BoardEntry | null;
}

/**
 * Of two runs that are as fast, the one that came first stays in front. `person` is the number of the player on
 * GitHub, when it is known.
 */
export function placingOf({ runs, count }: Board['lists']['128'], ticks: number, person: number | null): Placing {
  const others = runs.filter(({ user }) => user.id !== person);
  const ahead = others.filter((entry) => entry.ticks <= ticks).length;
  const isBehind = ahead === others.length && count > runs.length;
  return { place: isBehind ? null : ahead + 1, leader: runs[0] ?? null, own: runs.find(({ user }) => user.id === person) ?? null };
}
