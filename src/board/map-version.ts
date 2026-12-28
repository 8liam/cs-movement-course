import { LIST_IDS } from './board-file.config';
import type { Board } from './board-file';

/** The number for a version of this map that has no board yet. One more than the newest that has a board. */
export function nextVersion(boards: readonly Board[], map: string): number {
  return Math.max(0, ...boards.filter((board) => board.map === map).map(({ mapVersion = 0 }) => mapVersion)) + 1;
}

/**
 * Gives a number to the boards from before there were any, and leaves the others as they are. Of two old boards
 * of a map nothing says which was first, only that the open one is the newest.
 */
export function numberBoards(boards: readonly Board[]): readonly Board[] {
  const numbered = boards.filter((board) => board.mapVersion !== undefined);
  const old = boards.filter((board) => board.mapVersion === undefined).toSorted((a, b) => Number(a.isOpen) - Number(b.isOpen));
  for (const board of old) numbered.push({ ...board, mapVersion: nextVersion(numbered, board.map) });
  return numbered;
}

/** The runs in all lists of a board. */
export function runsOn({ lists }: Board): number {
  return LIST_IDS.reduce((sum, list) => sum + lists[list].count, 0);
}
