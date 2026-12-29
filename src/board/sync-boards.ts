import { SYNC_TEXT } from './board.config';
import type { Board } from './board-file';
import { BoardFolder } from './board-folder';
import { readMapHashes } from './board-maps';
import { makeBoard } from './make-board';
import { isSameMap, isSameOwner, nameToday, nextVersion, numberBoards } from './map-version';

export interface Sync {
  /** What changed, from the root of the repository. */
  readonly paths: readonly string[];
  /** For the log. */
  readonly notes: readonly string[];
  /** What a person has to look at. Everything else was still done. */
  readonly problems: readonly string[];
}

/** Goes by the files of the runs, and not by what the board says. One that can not be read is a run too. */
async function hasNoRuns(folder: BoardFolder, hash: string): Promise<boolean> {
  return (await folder.runs(hash).catch(() => null))?.length === 0;
}

/**
 * Gives every map a board, and closes those that no map has any more. Run it when a map changed, or when the
 * version of this package did. A new board is the next version of its map. An old one stays when somebody has a
 * run on it, and is deleted when nobody has. A board never goes to another person by itself.
 */
export async function syncBoards(root: string): Promise<Sync> {
  const folder = new BoardFolder(root);
  const { names, read, unread, folders, notes, problems } = await readMapHashes(root);
  const { boards: found, broken } = await folder.boards();
  const accounts = await folder.owners();
  const paths: string[] = [];
  const allNotes = [...notes];
  const allProblems = [...problems];
  /** What the runs say about the boards that can not be read, and have runs. */
  const lost = new Map<string, readonly string[]>();
  for (const hash of broken) {
    const maps = await folder.namesOnRuns(hash);
    if (maps.length > 0) lost.set(hash, maps);
  }
  const isOneOf = (maps: Iterable<string>, { map }: Board): boolean => [...maps].some((name) => isSameMap(name, map, accounts));
  const open = new Set(found.flatMap(({ isOpen, map }) => (isOpen ? [map] : [])));
  /** These have no board under their own name, so theirs can have the name that the folder had before. */
  const moved = [...unread].filter((name) => !open.has(name));
  const isUnread = (board: Board): boolean => unread.has(board.map) || (!read.has(board.map) && isOneOf(moved, board));
  /** A map that can not be read may still have its board. One that was read says for itself which it has. */
  const isKnown = (board: Board): boolean => !isUnread(board) && (problems.length === 0 || isOneOf([...read, ...unread], board));

  const kept: Board[] = [];
  const empty: Board[] = [];
  // A board that nobody ever had a run on says nothing, once no map has it any more.
  for (const board of found) (!names.has(board.hash) && isKnown(board) && (await hasNoRuns(folder, board.hash)) ? empty : kept).push(board);
  /** As they are going to be. The empty ones only count for the numbers. */
  const boards = new Map([...numberBoards(kept, accounts), ...empty].map((board) => [board.hash, board]));
  const before = new Map(found.map((board) => [board.hash, board]));
  const placed = new Set<string>();
  const healed = new Set<string>();

  const add = async (hash: string, ids: readonly string[]): Promise<void> => {
    const runs = await folder.runs(hash);
    // With runs on it a lost board is more than its runs: whose it is, and its number. Those are in the history.
    if (runs.length > 0 && broken.includes(hash)) return;
    const strangers = (id: string): readonly string[] => runs.flatMap(({ map }) => (isSameOwner(map, id, accounts) ? [] : [map]));
    const owner = ids.find((id) => strangers(id).length === 0);
    if (owner === undefined) {
      allProblems.push(...ids.map((id) => SYNC_TEXT.taken(id, strangers(id)[0] ?? '')));
      return;
    }
    // A map can have had another name when the runs came in, so this goes by the account.
    const [lostOne] = [...lost].find(([, maps]) => maps.some((map) => isSameOwner(map, owner, accounts))) ?? [];
    if (lostOne !== undefined) {
      allProblems.push(SYNC_TEXT.waits(owner, folder.boardPath(lostOne)));
      return;
    }
    if (!ids.every((id) => isSameOwner(owner, id, accounts))) allProblems.push(SYNC_TEXT.copies(ids, owner));
    for (const id of ids) if (id !== owner) allNotes.push(SYNC_TEXT.shared(id, owner));
    const board = makeBoard(owner, nextVersion([...boards.values()], owner, accounts), hash, runs);
    healed.add(await folder.writeBoard(board));
    boards.set(hash, board);
    placed.add(hash);
  };

  const keep = (board: Board, ids: readonly string[]): void => {
    if (board.isOpen && isUnread(board)) {
      // Its own map may be the same as before. Nobody else gets the board until that can be read.
      for (const id of ids) if (id !== board.map) allNotes.push(SYNC_TEXT.shared(id, board.map));
      return;
    }
    // A board keeps its map while that map is still the same one.
    const owner = ids.includes(board.map) ? board.map : ids.find((id) => isSameOwner(board.map, id, accounts));
    if (owner === undefined) {
      allProblems.push(...ids.map((id) => SYNC_TEXT.taken(id, board.map)));
      return;
    }
    for (const id of ids) if (id !== owner) allNotes.push(SYNC_TEXT.shared(id, owner));
    const all = [...boards.values()];
    // Two maps that became one, after somebody changed their name, can both have a version 1.
    const isFree = !all.some((other) => other !== board && other.mapVersion === board.mapVersion && isSameMap(other.map, owner, accounts));
    boards.set(board.hash, { ...board, map: owner, mapVersion: isFree ? board.mapVersion : nextVersion(all, owner, accounts), isOpen: true });
    placed.add(board.hash);
  };

  // First those that are there: one can go to another map of the same person, and then the numbers do not count it.
  const added: (readonly [string, readonly string[]])[] = [];
  for (const [hash, ids] of names) {
    const board = boards.get(hash);
    if (board === undefined) added.push([hash, ids]);
    else keep(board, ids);
  }
  for (const [hash, ids] of added) {
    try {
      await add(hash, ids);
    } catch {
      allProblems.push(SYNC_TEXT.brokenRuns(ids.join(', ')));
    }
  }
  for (const { hash } of empty) {
    boards.delete(hash);
    paths.push(await folder.deleteBoard(hash));
  }
  for (const board of boards.values()) {
    const isOpen = board.isOpen && (placed.has(board.hash) || !isKnown(board));
    const now = { ...board, isOpen, map: placed.has(board.hash) ? board.map : nameToday(board.map, folders, accounts) };
    const was = before.get(board.hash);
    if (was !== undefined && (was.isOpen !== now.isOpen || was.map !== now.map || was.mapVersion !== now.mapVersion)) paths.push(await folder.writeBoard(now));
  }
  paths.push(...healed);
  allProblems.push(...broken.map((hash) => folder.boardPath(hash)).filter((path) => !healed.has(path)).map((path) => SYNC_TEXT.broken(path)));
  return { paths: paths.toSorted(), notes: allNotes, problems: allProblems };
}
