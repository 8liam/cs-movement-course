import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import { checkMaps } from '../lib/map-folder/check-maps';
import type { GoodMap } from '../lib/map-folder/check-maps';
import type { FileNote } from '../lib/map-store/map-store.schema';
import { SYNC_TEXT } from './board.config';
import { BoardFolder } from './board-folder';
import { nameOf } from './board-map';
import { openBoardMaps } from './board-maps';
import { makeBoard } from './make-board';

export interface Sync {
  /** What changed, from the root of the repository. */
  readonly paths: readonly string[];
  /** For the log. */
  readonly notes: readonly string[];
}

/** Every map of every person. Their ids are the whole names. */
async function readMaps(root: string): Promise<{ readonly maps: readonly GoodMap[]; readonly problems: readonly FileNote[] }> {
  const { owners, problems } = await openBoardMaps(root);
  const checks = await Promise.all(owners.map(async ({ owner, path, folder }) => ({ owner, ...(await checkMaps(folder, path)) })));
  return {
    maps: checks.flatMap(({ owner, maps }) => maps.map(({ id, map }) => ({ id: nameOf({ owner, id }), map }))),
    problems: [...problems, ...checks.flatMap((check) => check.problems)],
  };
}

/**
 * Gives every map a board, and closes those that no map has any more. Run it when a map changed, or when the
 * version of this package did. Runs and old boards stay.
 */
export async function syncBoards(root: string): Promise<Sync> {
  const folder = new BoardFolder(root);
  const { maps, problems } = await readMaps(root);
  if (problems.length > 0) throw new Error(problems.map(({ file, messages }) => [file, ...messages].join('\n  ')).join('\n'));
  const boards = new Map((await folder.boards()).map((board) => [board.hash, board]));
  const owners = new Map<string, string[]>();
  const notes: string[] = [];
  for (const { id, map } of maps) {
    const room = layMap(map, id);
    if (room.definition.score !== 'time') {
      notes.push(SYNC_TEXT.noClock(id));
      continue;
    }
    const hash = mapHash(room);
    owners.set(hash, [...(owners.get(hash) ?? []), id]);
  }
  const paths: string[] = [];
  for (const [hash, [first = '', ...others]] of owners) {
    const board = boards.get(hash);
    // A board keeps its map while that map is still the same one.
    const owner = board !== undefined && others.includes(board.map) ? board.map : first;
    for (const id of [first, ...others]) if (id !== owner) notes.push(SYNC_TEXT.shared(id, owner));
    if (board === undefined) paths.push(await folder.writeBoard(makeBoard(owner, hash, await folder.runs(hash))));
    else if (!board.isOpen || board.map !== owner) paths.push(await folder.writeBoard({ ...board, map: owner, isOpen: true }));
  }
  for (const board of boards.values()) {
    if (board.isOpen && !owners.has(board.hash)) paths.push(await folder.writeBoard({ ...board, isOpen: false }));
  }
  return { paths, notes };
}
