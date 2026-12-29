import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import { LIMITS } from '../lib/map-file/map-file.config';
import { readMap } from '../lib/map-file/read-map';
import { safeText } from '../lib/map-file/safe-text';
import { MAPS_FOLDER } from '../lib/map-folder/map-folder.config';
import { idOfFile } from '../lib/map-folder/map-id';
import { CHANGE_LIMITS, CHANGE_TEXT, PLAIN_MODE } from './board.config';
import type { Board } from './board-file';
import { BoardFolder } from './board-folder';
import { nameOf, ownerOf, readName } from './board-map';
import type { BoardMap } from './board-map';
import { readMapHashes } from './board-maps';
import { crowdOf } from './crowd';
import type { ChangeAuthor } from './issue-event';
import { isSameMap, isSameOwner, nextVersion, numberBoards, runsOn } from './map-version';
import type { Accounts } from './map-version';

/** One file of a pull request, as git tells it. The name and the content come from a stranger. */
export interface FileChange {
  readonly path: string;
  /** Was it there before, and is it there after? */
  readonly kind: 'added' | 'changed' | 'other';
  /** Of the file after the change, as git writes it. */
  readonly mode: string;
  readonly size: number;
  readonly read: () => Promise<Uint8Array>;
}

export interface FileReport {
  readonly file: string;
  readonly problems: readonly string[];
  readonly notes: readonly string[];
}

export interface ChangeReport {
  readonly ok: boolean;
  readonly files: readonly FileReport[];
}

function report(file: string, problems: readonly string[], notes: readonly string[] = []): FileReport {
  return { file, problems, notes };
}

function decode(bytes: Uint8Array): string | null {
  try {
    // The mark at the start stays, as it does when the file is read from the disk.
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** The map that a path stands for. Null for everything that is no map. */
function mapOf(path: string): BoardMap | null {
  const [folder, owner = '', name = '', ...deeper] = path.split('/');
  const id = idOfFile(name);
  return folder === MAPS_FOLDER && ownerOf(owner) === owner && id !== null && deeper.length === 0 ? { owner, id } : null;
}

async function checkFile({ path, kind, mode, size, read }: FileChange, names: Map<string, string>, { boards, broken, owners }: BoardState, author: string): Promise<FileReport> {
  const map = mapOf(path);
  if (map === null) return report(path, [CHANGE_TEXT.notMap(author)]);
  if (map.owner !== author) return report(path, [CHANGE_TEXT.otherOwner(author)]);
  if (kind === 'other') return report(path, [CHANGE_TEXT.removed]);
  if (mode !== PLAIN_MODE) return report(path, [CHANGE_TEXT.mode]);
  if (size > LIMITS.file) return report(path, [CHANGE_TEXT.size(size, LIMITS.file)]);
  const text = decode(await read());
  if (text === null) return report(path, [CHANGE_TEXT.encoding]);
  const reading = readMap(text);
  if (!reading.ok) return report(path, reading.problems.map(({ message }) => message));
  const id = nameOf(map);
  const room = layMap(reading.map, id);
  if (room.definition.score !== 'time') return report(path, [CHANGE_TEXT.noClock]);
  const crowd = crowdOf(room);
  if (crowd > CHANGE_LIMITS.crowd) return report(path, [CHANGE_TEXT.crowd(crowd, CHANGE_LIMITS.crowd)]);
  const hash = mapHash(room);
  const other = names.get(hash);
  if (other !== undefined && other !== id) return report(path, [CHANGE_TEXT.sameMap(other)]);
  // Nobody can say whose board that is until a maintainer took it back.
  if (broken.has(hash)) return report(path, [CHANGE_TEXT.brokenBoard]);
  // The board of a map that is gone or was changed may be closed, but it has runs on it.
  const before = boards.find((board) => board.hash === hash)?.map;
  if (before !== undefined && !isSameOwner(before, id, owners)) return report(path, [CHANGE_TEXT.takenBoard(before)]);
  names.set(hash, id);
  return report(path, [], [...versionNotes(boards, owners, id, hash, kind === 'added'), ...reading.warnings.map(({ message }) => message)]);
}

/** What a change does to the board of a map that is here already. */
function versionNotes(boards: readonly Board[], owners: Accounts, map: string, hash: string, isNew: boolean): readonly string[] {
  // Such a board can have another name, but not another owner: that was looked at before.
  const then = boards.find((board) => board.hash === hash);
  if (isNew && then === undefined) return [CHANGE_TEXT.newMap];
  const now = boards.find((board) => board.isOpen && isSameMap(board.map, map, owners));
  if (now !== undefined && now === then) return [CHANGE_TEXT.sameBoard];
  // Those without a number and without a run are gone by the time that the others get theirs.
  const counted = numberBoards(boards.filter((board) => board.mapVersion !== undefined || runsOn(board) > 0), owners);
  const left = now === undefined ? 0 : runsOn(now);
  return [
    then === undefined ? CHANGE_TEXT.newVersion(nextVersion(counted, map, owners)) : CHANGE_TEXT.oldVersion(runsOn(then)),
    ...(left === 0 ? [] : [CHANGE_TEXT.leftBehind(left)]),
  ];
}

/** Why the folder with the name of this account is not theirs, or null when it is, or is still free. */
function notTheirs(folder: string, id: number, { boards, owners, maps }: BoardState): string | null {
  const owner = owners.get(folder);
  if (owner !== undefined) return owner === id ? null : CHANGE_TEXT.otherAccount(folder);
  const [before] = [...owners].find(([, account]) => account === id) ?? [];
  if (before !== undefined) return CHANGE_TEXT.newName(before, folder);
  // There are maps, and nobody has written down whose they are. A name alone does not prove it.
  const names = [...[...maps.values()].flat(), ...boards.filter(({ isOpen }) => isOpen).map(({ map }) => map)];
  return names.some((name) => readName(name)?.owner === folder) ? CHANGE_TEXT.noAccount(folder) : null;
}

/** What is on the branch that a pull request goes to. */
export interface BoardState {
  readonly boards: readonly Board[];
  /** The hashes of the boards that can not be read. */
  readonly broken: ReadonlySet<string>;
  readonly owners: Accounts;
  /** The names of the maps, for each hash. They count before their boards are made. */
  readonly maps: ReadonlyMap<string, readonly string[]>;
}

export async function readBoardState(root: string): Promise<BoardState> {
  const folder = new BoardFolder(root);
  const [{ boards, broken }, { names: maps }] = [await folder.boards(), await readMapHashes(root)];
  return { boards, broken: new Set([...maps.keys()].filter((hash) => broken.includes(folder.boardPath(hash)))), owners: await folder.owners(), maps };
}

/** Says whether a pull request brings maps of its author and nothing else. */
export async function checkChange(changes: readonly FileChange[], { id, login }: ChangeAuthor, state: BoardState): Promise<ChangeReport> {
  if (changes.length === 0) return { ok: false, files: [report('', [CHANGE_TEXT.nothing])] };
  if (changes.length > CHANGE_LIMITS.files) return { ok: false, files: [report('', [CHANGE_TEXT.tooMany(changes.length)])] };
  const author = ownerOf(login);
  if (author === null) return { ok: false, files: [report('', [CHANGE_TEXT.noFolder])] };
  const stranger = notTheirs(author, id, state);
  if (stranger !== null) return { ok: false, files: [report('', [stranger])] };
  const names = new Map([...state.maps].flatMap(([hash, [first]]) => (first === undefined ? [] : [[hash, first]])));
  const files: FileReport[] = [];
  for (const change of changes) files.push(await checkFile(change, names, state, author));
  return { ok: files.every(({ problems }) => problems.length === 0), files };
}

/** Marks that a line in the log of a workflow can give orders with, wherever they stand in it. */
const ORDERS = /:(?=:)|#(?=#\[)/g;

function quiet(text: string, most: number): string {
  return safeText(text, most).replaceAll(ORDERS, '$& ');
}

/** The report for people. No line of it can be an order to the workflow, whatever the files are called. */
export function changeText({ ok, files }: ChangeReport): string {
  const lines = files.flatMap(({ file, problems, notes }) => {
    const said = [...problems, ...notes];
    const cut = said.slice(0, CHANGE_LIMITS.messages).map((message) => `  - ${quiet(message, CHANGE_LIMITS.message)}`);
    const left = said.length - cut.length;
    return [...(file === '' ? [] : [`${problems.length > 0 ? 'no' : 'ok'}  ${quiet(file, CHANGE_LIMITS.name)}`]), ...cut, ...(left > 0 ? [`  - ${CHANGE_TEXT.more(left)}`] : [])];
  });
  return [ok ? CHANGE_TEXT.good : CHANGE_TEXT.bad, ...lines].join('\n');
}

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

/** The same for the summary of a workflow, which is Markdown. In a `pre` nothing of it is read as such. */
export function changeSummary(change: ChangeReport): string {
  return `<pre>\n${changeText(change).replaceAll(/[&<>]/g, (letter) => ENTITIES[letter] ?? letter)}\n</pre>\n`;
}
