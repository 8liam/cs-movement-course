import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import type { Stats } from 'node:fs';
import { lstat, mkdir, open, readdir, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { LIMITS } from '../map-file/map-file.config';
import { readMap } from '../map-file/read-map';
import type { Revision, StoreFailure, StoreResult, StoredMap } from '../map-store/map-store.types';
import { MAPS_FOLDER, MAP_EXTENSION, MAP_FOLDER_TEXT, REPLACE_RETRY, TRASH_FOLDER } from './map-folder.config';
import type { MapFolder } from './map-folder.types';
import { idOfFile, idProblem } from './map-id';

type Found = StoreResult<StoredMap | null>;

/** Windows has no such flag. There the look at the file before opening it has to do. */
const READ_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

function refused(...messages: readonly string[]): StoreFailure {
  return { ok: false, reason: 'refused', messages };
}

function codeOf(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : '';
}

function revisionOf(bytes: string | Buffer): Revision {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Never follows a link. Null when nothing is there. */
async function look(path: string): Promise<Stats | null> {
  try {
    return await lstat(path);
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return null;
    throw error;
  }
}

async function replace(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(from, to);
    } catch (error) {
      const mayPass = process.platform === 'win32' && REPLACE_RETRY.codes.some((code) => code === codeOf(error));
      if (!mayPass || attempt === REPLACE_RETRY.times) throw error;
      await wait(REPLACE_RETRY.wait);
    }
  }
}

/** Another program sees the old file or the new one, and never half of one. */
async function writeWhole(folder: string, target: string, text: string): Promise<void> {
  const temporary = join(folder, `.${randomUUID()}.tmp`);
  try {
    const file = await open(temporary, 'wx');
    try {
      await file.writeFile(text);
      await file.sync();
    } finally {
      await file.close();
    }
    await replace(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
}

/** Runs one piece of work after the other, in the order they came. */
function createQueue(): <Value>(work: () => Promise<Value>) => Promise<Value> {
  let last: Promise<unknown> = Promise.resolve();
  return (work) => {
    const next = last.then(work);
    last = next.catch(() => undefined);
    return next;
  };
}

/**
 * The maps in `<root>/maps`, or in another folder of `root`, and nothing else on the disk. A name goes through
 * `idProblem` before it becomes a path, and links are never followed, so there is no way out of that folder.
 */
export function openMapFolder(root: string, path: string = MAPS_FOLDER): MapFolder {
  const folder = join(root, path);
  const trash = join(folder, TRASH_FOLDER);
  const inTurn = createQueue();
  const pathOf = (id: string): string => join(folder, id + MAP_EXTENSION);

  /** Null when the folder can be used or is not there yet. */
  async function folderProblem(): Promise<StoreFailure | null> {
    const stats = await look(folder);
    if (stats === null || stats.isDirectory()) return null;
    return refused(stats.isSymbolicLink() ? MAP_FOLDER_TEXT.folderLink : MAP_FOLDER_TEXT.folderFile);
  }

  /** The map as it is now, or null when there is no such file. */
  async function find(id: string): Promise<Found> {
    const wrongId = idProblem(id);
    if (wrongId !== null) return refused(wrongId);
    const wrongFolder = await folderProblem();
    if (wrongFolder !== null) return wrongFolder;
    const stats = await look(pathOf(id));
    if (stats === null) return { ok: true, value: null };
    if (!stats.isFile()) return refused(MAP_FOLDER_TEXT.fileLink);
    if (stats.size > LIMITS.file) return refused(MAP_FOLDER_TEXT.size(stats.size));
    let bytes: Buffer;
    try {
      const file = await open(pathOf(id), READ_FLAGS);
      try {
        bytes = await file.readFile();
      } finally {
        await file.close();
      }
    } catch (error) {
      if (codeOf(error) === 'ENOENT') return { ok: true, value: null };
      // It became a link since the look at it.
      if (codeOf(error) === 'ELOOP') return refused(MAP_FOLDER_TEXT.fileLink);
      throw error;
    }
    return { ok: true, value: { id, revision: revisionOf(bytes), text: bytes.toString('utf8') } };
  }

  /** The map, if it is still the one that `base` names. */
  async function findSame(id: string, base: Revision): Promise<StoreResult<StoredMap>> {
    const found = await find(id);
    if (!found.ok) return found;
    const { value } = found;
    return value?.revision === base ? { ok: true, value } : { ok: false, reason: 'changed', current: value };
  }

  async function files(): Promise<readonly string[]> {
    if ((await folderProblem()) !== null || (await look(folder)) === null) return [];
    const names = await readdir(folder);
    return names
      .filter((name) => !name.startsWith('.') && name.toLowerCase().endsWith(MAP_EXTENSION))
      .toSorted((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  }

  return {
    files,
    list: async () => {
      const problem = await folderProblem();
      if (problem !== null) return problem;
      const ids = (await files()).flatMap((name) => idOfFile(name) ?? []);
      const found = await Promise.all(ids.map(find));
      const maps = found.flatMap((result) => (result.ok && result.value !== null ? [result.value] : []));
      return { ok: true, value: maps.map(({ id, revision }) => ({ id, revision })) };
    },
    load: async (id) => {
      const found = await find(id);
      if (!found.ok) return found;
      return found.value === null ? { ok: false, reason: 'changed', current: null } : { ok: true, value: found.value };
    },
    save: (id, text, base) =>
      inTurn(async () => {
        const found = base === null ? await find(id) : await findSame(id, base);
        if (!found.ok) return found;
        if (base === null && found.value !== null) return { ok: false, reason: 'exists' };
        const reading = readMap(text);
        if (!reading.ok) return refused(...reading.problems.map(({ message }) => message));
        await mkdir(folder, { recursive: true });
        await writeWhole(folder, pathOf(id), text);
        return { ok: true, value: { id, revision: revisionOf(text) } };
      }),
    rename: (id, to, base) =>
      inTurn(async () => {
        const target = await find(to);
        if (!target.ok) return target;
        const found = await findSame(id, base);
        if (!found.ok) return found;
        if (target.value !== null) return { ok: false, reason: 'exists' };
        await replace(pathOf(id), pathOf(to));
        return { ok: true, value: { id: to, revision: base } };
      }),
    remove: (id, base) =>
      inTurn(async () => {
        const found = await findSame(id, base);
        if (!found.ok) return found;
        const stats = await look(trash);
        if (stats !== null && !stats.isDirectory()) return refused(MAP_FOLDER_TEXT.trashLink);
        await mkdir(trash, { recursive: true });
        // Windows allows no colon in a name.
        const time = new Date().toISOString().replaceAll(/[:.]/g, '-');
        // The id at the end is for two that go in the same moment.
        await replace(pathOf(id), join(trash, `${id}.${time}.${randomUUID().slice(0, 8)}${MAP_EXTENSION}`));
        return { ok: true, value: null };
      }),
  };
}
