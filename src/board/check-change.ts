import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import { LIMITS } from '../lib/map-file/map-file.config';
import { readMap } from '../lib/map-file/read-map';
import { safeText } from '../lib/map-file/safe-text';
import { MAPS_FOLDER } from '../lib/map-folder/map-folder.config';
import { idOfFile } from '../lib/map-folder/map-id';
import { CHANGE_LIMITS, CHANGE_TEXT, PLAIN_MODE } from './board.config';
import type { Board } from './board-file';
import { nameOf, ownerOf, readName } from './board-map';
import type { BoardMap } from './board-map';
import type { ChangeAuthor } from './issue-event';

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
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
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

async function checkFile({ path, kind, mode, size, read }: FileChange, names: Map<string, string>, boards: readonly Board[], author: string): Promise<FileReport> {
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
  const hash = mapHash(room);
  const other = names.get(hash);
  if (other !== undefined && other !== id) return report(path, [CHANGE_TEXT.sameMap(other)]);
  names.set(hash, id);
  const isSame = boards.some((board) => board.isOpen && board.map === id && board.hash === hash);
  const news = kind === 'added' ? CHANGE_TEXT.newMap : isSame ? CHANGE_TEXT.sameBoard : CHANGE_TEXT.newBoard;
  return report(path, [], [news, ...reading.warnings.map(({ message }) => message)]);
}

/** Why the folder with the name of this account is not theirs, or null when it is, or is still free. */
function notTheirs(folder: string, id: number, boards: readonly Board[], owners: ReadonlyMap<string, number>): string | null {
  const owner = owners.get(folder);
  if (owner !== undefined) return owner === id ? null : CHANGE_TEXT.otherAccount(folder);
  const [before] = [...owners].find(([, account]) => account === id) ?? [];
  if (before !== undefined) return CHANGE_TEXT.newName(before, folder);
  // There are maps, and nobody has written down whose they are. A name alone does not prove it.
  return boards.some(({ isOpen, map }) => isOpen && readName(map)?.owner === folder) ? CHANGE_TEXT.noAccount(folder) : null;
}

/**
 * Says whether a pull request brings maps of its author and nothing else. `boards` are those of the branch it goes
 * to, `author` is whoever opened it, and `owners` says which account each folder belongs to.
 */
export async function checkChange(changes: readonly FileChange[], boards: readonly Board[], { id, login }: ChangeAuthor, owners: ReadonlyMap<string, number>): Promise<ChangeReport> {
  if (changes.length === 0) return { ok: false, files: [report('', [CHANGE_TEXT.nothing])] };
  if (changes.length > CHANGE_LIMITS.files) return { ok: false, files: [report('', [CHANGE_TEXT.tooMany(changes.length)])] };
  const author = ownerOf(login);
  if (author === null) return { ok: false, files: [report('', [CHANGE_TEXT.noFolder])] };
  const stranger = notTheirs(author, id, boards, owners);
  if (stranger !== null) return { ok: false, files: [report('', [stranger])] };
  const names = new Map(boards.filter(({ isOpen }) => isOpen).map(({ hash, map }) => [hash, map]));
  const files: FileReport[] = [];
  for (const change of changes) files.push(await checkFile(change, names, boards, author));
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
