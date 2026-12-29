import { lstat, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { BOARDS_FOLDER, BOARD_LIMITS, BOARD_VERSION, FILE_EXTENSION, HASH_PATTERN, LIST_IDS, OWNERS_FOLDER, PEOPLE_FOLDER, REMOVED_FILE, RUNS_FOLDER } from './board-file.config';
import { ownerOf } from './board-map';
import { boardSchema, fileText, listOf, ownerFileSchema, personFileSchema, removedFileSchema, runFileSchema } from './board-file';
import type { Board, ListId, PersonFile, RunFile } from './board-file';

interface Schema<Content> {
  parse(raw: unknown): Content;
}

const RUN_FILE = /^[1-9]\d*\.json$/;

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

/** Null when there is no such file. Throws for one that is broken, so that nothing is built on it. */
async function read<Content>(path: string, limit: number, schema: Schema<Content>): Promise<Content | null> {
  try {
    const stats = await lstat(path);
    if (!stats.isFile() || stats.size > limit) throw new Error(`${path} is no plain file or too large.`);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  try {
    const raw: unknown = JSON.parse(await readFile(path, 'utf8'));
    return schema.parse(raw);
  } catch (cause) {
    throw new Error(`${path} can not be read. Take it back from the history.`, { cause });
  }
}

async function namesIn(folder: string): Promise<readonly string[]> {
  try {
    return (await readdir(folder)).toSorted();
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

/**
 * The files of a board repository, apart from the maps. The only things that become part of a path are the hash
 * of a map, which is made here and never taken from a run, the name of a list, the number of a person, and the
 * name of a folder that is in `maps/`.
 */
export class BoardFolder {
  private readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  async board(hash: string): Promise<Board | null> {
    const path = this.boardPath(hash);
    const board = await read(join(this.root, path), BOARD_LIMITS.boardFile, boardSchema);
    if (board !== null && board.hash !== hash) throw new Error(`${path} is the board of another map.`);
    return board;
  }

  /** All that can be read, and the hashes of those that can not. One that is broken is no reason to stop everybody. */
  async boards(): Promise<{ readonly boards: readonly Board[]; readonly broken: readonly string[] }> {
    const hashes = (await namesIn(join(this.root, BOARDS_FOLDER))).flatMap((name) => {
      const hash = name.slice(0, -FILE_EXTENSION.length);
      return name.endsWith(FILE_EXTENSION) && HASH_PATTERN.test(hash) ? [hash] : [];
    });
    const boards: Board[] = [];
    const broken: string[] = [];
    for (const hash of hashes) {
      try {
        const board = await this.board(hash);
        if (board !== null) boards.push(board);
      } catch {
        broken.push(hash);
      }
    }
    return { boards, broken };
  }

  person(id: number): Promise<PersonFile | null> {
    return read(join(this.root, this.personPath(id)), BOARD_LIMITS.runFile, personFileSchema);
  }

  /** The number of the account that each folder in `maps/` belongs to. */
  async owners(): Promise<ReadonlyMap<string, number>> {
    const names = (await namesIn(join(this.root, OWNERS_FOLDER))).filter((name) => name.endsWith(FILE_EXTENSION));
    const found = await Promise.all(
      names.map(async (name) => {
        const owner = name.slice(0, -FILE_EXTENSION.length);
        const file = await read(join(this.root, this.ownerPath(owner)), BOARD_LIMITS.runFile, ownerFileSchema);
        return file === null ? [] : [[owner, file.id] as const];
      }),
    );
    return new Map(found.flat());
  }

  /** The prints of runs that a maintainer took away from this version of a map. */
  async removed(hash: string): Promise<readonly string[]> {
    return (await read(join(this.root, this.removedPath(hash)), BOARD_LIMITS.boardFile, removedFileSchema))?.prints ?? [];
  }

  async run(hash: string, list: ListId, person: number): Promise<RunFile | null> {
    return (await this.runsIn(hash, list)).find(({ user }) => user.id === person) ?? null;
  }

  /** Every run that is kept for this version of a map, in all lists. */
  async runs(hash: string): Promise<readonly RunFile[]> {
    const lists = await Promise.all(LIST_IDS.map((list) => this.runsIn(hash, list)));
    return lists.flat();
  }

  /** The names that a map had when its runs came in. For a board that is lost: runs that are broken are left out. */
  async namesOnRuns(hash: string): Promise<readonly string[]> {
    const names = new Set<string>();
    for (const list of LIST_IDS) {
      const folder = join(this.root, this.listPath(hash, list));
      for (const name of await namesIn(folder)) {
        const run = RUN_FILE.test(name) ? await read(join(folder, name), BOARD_LIMITS.runFile, runFileSchema).catch(() => null) : null;
        if (run !== null) names.add(run.map);
      }
    }
    return [...names];
  }

  private async runsIn(hash: string, list: ListId): Promise<readonly RunFile[]> {
    const folder = join(this.root, this.listPath(hash, list));
    const runs: RunFile[] = [];
    // One at a time: there may be thousands, and a system only opens so many at once.
    for (const name of await namesIn(folder)) {
      const run = RUN_FILE.test(name) ? await read(join(folder, name), BOARD_LIMITS.runFile, runFileSchema) : null;
      if (run === null) continue;
      if (this.runPath(run) !== `${this.listPath(hash, list)}/${name}`) throw new Error(`${this.runPath(run)} is in the wrong place.`);
      runs.push(run);
    }
    return runs;
  }

  /** Each gives the path that it wrote, from the root of the repository and with forward slashes. */
  writeBoard(board: Board): Promise<string> {
    return this.write(this.boardPath(board.hash), fileText(board));
  }

  async deleteBoard(hash: string): Promise<string> {
    const path = this.boardPath(hash);
    await rm(join(this.root, path));
    return path;
  }

  writeRun(run: RunFile): Promise<string> {
    return this.write(this.runPath(run), fileText(run));
  }

  writePerson(id: number, person: PersonFile): Promise<string> {
    return this.write(this.personPath(id), fileText(person));
  }

  writeRemoved(hash: string, prints: readonly string[]): Promise<string> {
    return this.write(this.removedPath(hash), fileText({ version: BOARD_VERSION, prints: [...prints] }));
  }

  async deleteRun(run: RunFile): Promise<string> {
    const path = this.runPath(run);
    await rm(join(this.root, path));
    return path;
  }

  writeOwner(owner: string, id: number): Promise<string> {
    return this.write(this.ownerPath(owner), fileText({ version: BOARD_VERSION, id }));
  }

  private async write(path: string, text: string): Promise<string> {
    const target = join(this.root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, text);
    return path;
  }

  /** From the root of the repository. */
  boardPath(hash: string): string {
    return `${BOARDS_FOLDER}/${this.checked(hash)}${FILE_EXTENSION}`;
  }

  private removedPath(hash: string): string {
    return `${RUNS_FOLDER}/${this.checked(hash)}/${REMOVED_FILE}`;
  }

  private listPath(hash: string, list: ListId): string {
    return `${RUNS_FOLDER}/${this.checked(hash)}/${list}`;
  }

  private runPath(run: RunFile): string {
    return `${this.listPath(run.hash, listOf(run))}/${run.user.id}${FILE_EXTENSION}`;
  }

  private personPath(id: number): string {
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Not the number of a person.');
    return `${PEOPLE_FOLDER}/${id}${FILE_EXTENSION}`;
  }

  private ownerPath(owner: string): string {
    if (ownerOf(owner) !== owner) throw new Error('Not the name of a folder.');
    return `${OWNERS_FOLDER}/${owner}${FILE_EXTENSION}`;
  }

  private checked(hash: string): string {
    if (!HASH_PATTERN.test(hash)) throw new Error('Not the hash of a map.');
    return hash;
  }
}
