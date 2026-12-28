import { LIST_IDS } from './board-file.config';
import type { Board } from './board-file';

/** The number for a version of this map that has no board yet. One more than the newest that has a board. */
export function nextVersion(boards: readonly Board[], map: string): number {
  return Math.max(0, ...boards.filter((board) => board.map === map).map(({ mapVersion = 0 }) => mapVersion)) + 1;
}

/** The runs in all lists of a board. */
export function runsOn({ lists }: Board): number {
  return LIST_IDS.reduce((sum, list) => sum + lists[list].count, 0);
}
