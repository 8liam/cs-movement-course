import { LIST_IDS } from './board-file.config';
import type { ListId } from './board-file';
import type { BoardFolder } from './board-folder';
import { makeLists } from './make-board';

export function isListId(text: string): text is ListId {
  return LIST_IDS.some((id) => id === text);
}

/**
 * Takes the run of a person out of a list for good: its file is deleted, its print is kept so that it can not be
 * sent again, and the lists are made again. Gives the paths that changed, or null when there is no such run.
 */
export async function takeRunAway(folder: BoardFolder, hash: string, list: ListId, person: number): Promise<readonly string[] | null> {
  const board = await folder.board(hash);
  const run = await folder.run(hash, list, person);
  if (board === null || run === null) return null;
  const prints = await folder.removed(hash);
  const removed = await folder.writeRemoved(hash, [...new Set([...prints, run.print])].toSorted());
  const gone = await folder.deleteRun(run);
  return [removed, gone, await folder.writeBoard({ ...board, lists: makeLists(await folder.runs(hash)) })];
}
