import { LIST_IDS } from './board-file.config';
import type { Board } from './board-file';
import { nameOf, readName } from './board-map';

/** The account that each folder belongs to. */
export type Accounts = ReadonlyMap<string, number>;

/** Do both maps belong to one account? Two names can, after somebody changed theirs. */
export function isSameOwner(name: string, other: string, accounts: Accounts): boolean {
  const [one, two] = [readName(name)?.owner, readName(other)?.owner];
  // Boards from before maps had owners belong to nobody.
  if (one === undefined || two === undefined || one === two) return true;
  const account = accounts.get(one);
  return account !== undefined && account === accounts.get(two);
}

/** Are these names of one map? A closed board keeps the name that the folder had, when somebody changed theirs. */
export function isSameMap(name: string, other: string, accounts: Accounts): boolean {
  if (name === other) return true;
  const [one, two] = [readName(name), readName(other)];
  return one !== null && two !== null && one.id === two.id && isSameOwner(name, other, accounts);
}

/** The name for a board whose folder is gone. When its owner has another folder now, the board goes with them. */
export function nameToday(map: string, folders: readonly string[], accounts: Accounts): string {
  const name = readName(map);
  if (name === null || folders.includes(name.owner)) return map;
  return folders.map((owner) => nameOf({ owner, id: name.id })).find((other) => isSameOwner(map, other, accounts)) ?? map;
}

/** The number for a version of this map that has no board yet. One more than the newest that has a board. */
export function nextVersion(boards: readonly Board[], map: string, accounts: Accounts): number {
  return Math.max(0, ...boards.filter((board) => isSameMap(board.map, map, accounts)).map(({ mapVersion = 0 }) => mapVersion)) + 1;
}

/**
 * Gives a number to the boards from before there were any, and leaves the others as they are. Of two old boards
 * of a map nothing says which was first, only that the open one is the newest. Two boards of a map can have one
 * number after somebody took a lost one back from the history. The open one keeps it then.
 */
export function numberBoards(boards: readonly Board[], accounts: Accounts): readonly Board[] {
  const numbered: Board[] = [];
  const others: Board[] = [];
  for (const board of boards.toSorted((a, b) => Number(b.isOpen) - Number(a.isOpen))) {
    const isTaken = numbered.some((other) => other.mapVersion === board.mapVersion && isSameMap(other.map, board.map, accounts));
    (board.mapVersion === undefined || isTaken ? others : numbered).push(board);
  }
  for (const board of others.toReversed()) numbered.push({ ...board, mapVersion: nextVersion(numbered, board.map, accounts) });
  return numbered;
}

/** The runs in all lists of a board. */
export function runsOn({ lists }: Board): number {
  return LIST_IDS.reduce((sum, list) => sum + lists[list].count, 0);
}
