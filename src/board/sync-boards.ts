import { SYNC_TEXT } from './board.config';
import type { Board } from './board-file';
import { BoardFolder } from './board-folder';
import { readName } from './board-map';
import { readMapHashes } from './board-maps';
import { makeBoard } from './make-board';
import { nextVersion, numberBoards } from './map-version';

export interface Sync {
  /** What changed, from the root of the repository. */
  readonly paths: readonly string[];
  /** For the log. */
  readonly notes: readonly string[];
  /** What a person has to look at. Everything else was still done. */
  readonly problems: readonly string[];
}

/** Do both maps belong to one account? Two names can, after somebody changed theirs. */
export function isSameOwner(name: string, other: string, accounts: ReadonlyMap<string, number>): boolean {
  const [one, two] = [readName(name)?.owner, readName(other)?.owner];
  // Boards from before maps had owners belong to nobody.
  if (one === undefined || two === undefined || one === two) return true;
  const account = accounts.get(one);
  return account !== undefined && account === accounts.get(two);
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
  const { names, notes, problems } = await readMapHashes(root);
  const { boards: found, broken } = await folder.boards();
  const maps = new Set(names.keys());
  const kept: Board[] = [];
  const empty: Board[] = [];
  // A board that nobody ever had a run on says nothing, once no map has it any more.
  for (const board of found) (maps.has(board.hash) || !(await hasNoRuns(folder, board.hash)) ? kept : empty).push(board);
  const boards = [...numberBoards(kept), ...empty];
  const unnumbered = new Set(found.filter((board) => board.mapVersion === undefined).map((board) => board.hash));
  const accounts = await folder.owners();
  const known = new Map(boards.map((board) => [board.hash, board]));
  const paths: string[] = [];
  const allNotes = [...notes];
  const allProblems = [...problems];
  const healed = new Set<string>();

  const place = async (hash: string, ids: readonly string[], board: Board | undefined): Promise<void> => {
    // A board keeps its map while that map is still the same one.
    const owner = board === undefined ? ids[0] : ids.includes(board.map) ? board.map : ids.find((id) => isSameOwner(board.map, id, accounts));
    if (owner === undefined) {
      allProblems.push(...ids.map((id) => SYNC_TEXT.taken(id, board?.map ?? '')));
      return;
    }
    if (board === undefined && !ids.every((id) => isSameOwner(owner, id, accounts))) allProblems.push(SYNC_TEXT.copies(ids, owner));
    for (const id of ids) if (id !== owner) allNotes.push(SYNC_TEXT.shared(id, owner));
    // One that is broken is made again too: there is nothing in a board that is not in its runs.
    if (board === undefined) {
      healed.add(await folder.writeBoard(makeBoard(owner, nextVersion(boards, owner), hash, await folder.runs(hash))));
      return;
    }
    // Two maps that became one, after somebody changed their name, can both have a version 1.
    const isFree = !boards.some((other) => other !== board && other.map === owner && other.mapVersion === board.mapVersion);
    const mapVersion = isFree ? board.mapVersion : nextVersion(boards, owner);
    if (!board.isOpen || board.map !== owner || board.mapVersion !== mapVersion || unnumbered.has(hash)) paths.push(await folder.writeBoard({ ...board, map: owner, mapVersion, isOpen: true }));
  };

  for (const [hash, ids] of names) {
    try {
      await place(hash, ids, known.get(hash));
    } catch {
      allProblems.push(SYNC_TEXT.brokenRuns(ids.join(', ')));
    }
  }
  paths.push(...healed);
  allProblems.push(...broken.filter((path) => !healed.has(path)).map((path) => SYNC_TEXT.broken(path)));
  // A map that can not be read may still have one of these.
  if (problems.length === 0) {
    for (const { hash } of empty) paths.push(await folder.deleteBoard(hash));
    for (const board of boards) {
      if (maps.has(board.hash) || empty.includes(board)) continue;
      if (board.isOpen || unnumbered.has(board.hash)) paths.push(await folder.writeBoard({ ...board, isOpen: false }));
    }
  }
  return { paths, notes: allNotes, problems: allProblems };
}
