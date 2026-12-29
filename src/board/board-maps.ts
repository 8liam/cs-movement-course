import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import { checkMaps } from '../lib/map-folder/check-maps';
import { openMapFolder } from '../lib/map-folder/map-folder';
import { MAPS_FOLDER, MAP_EXTENSION, MAP_FOLDER_TEXT } from '../lib/map-folder/map-folder.config';
import type { MapFolder } from '../lib/map-folder/map-folder.types';
import { idOfFile } from '../lib/map-folder/map-id';
import type { FileNote } from '../lib/map-store/map-store.schema';
import { OWNER_TEXT, SYNC_TEXT } from './board.config';
import { nameOf, ownerOf } from './board-map';

export interface OwnerMaps {
  readonly owner: string;
  /** From the root of the repository. */
  readonly path: string;
  readonly folder: MapFolder;
}

export interface BoardMaps {
  readonly owners: readonly OwnerMaps[];
  /** What is in `maps/` and does not belong there. */
  readonly problems: readonly FileNote[];
}

/** The maps of a board repository: a folder for each person. Links are never followed. */
export async function openBoardMaps(root: string): Promise<BoardMaps> {
  const maps = join(root, MAPS_FOLDER);
  if (!(await lstat(maps)).isDirectory()) return { owners: [], problems: [{ file: MAPS_FOLDER, messages: [MAP_FOLDER_TEXT.folderLink] }] };
  const owners: OwnerMaps[] = [];
  const problems: FileNote[] = [];
  const entries = await readdir(maps, { withFileTypes: true });
  for (const entry of entries.toSorted((a, b) => (a.name < b.name ? -1 : 1))) {
    const { name } = entry;
    const path = `${MAPS_FOLDER}/${name}`;
    if (name.startsWith('.')) continue;
    if (entry.isDirectory() && ownerOf(name) === name) owners.push({ owner: name, path, folder: openMapFolder(root, path) });
    else if (!entry.isFile() || name.toLowerCase().endsWith(MAP_EXTENSION)) problems.push({ file: path, messages: [OWNER_TEXT.place] });
  }
  return { owners, problems };
}

export interface MapHashes {
  /** The names of the maps that can have a board, for each hash. Nearly always one. */
  readonly names: ReadonlyMap<string, readonly string[]>;
  /** The names of all maps that could be read, with and without a clock. */
  readonly read: ReadonlySet<string>;
  /** The names of the maps whose files are there and can not be read. */
  readonly unread: ReadonlySet<string>;
  /** The folders of people. */
  readonly folders: readonly string[];
  /** Maps without a clock. */
  readonly notes: readonly string[];
  /** Files that can not be read or are in the wrong place, one text for each. */
  readonly problems: readonly string[];
}

/** Reads every map of every person. One that is broken does not keep the others from being read. */
export async function readMapHashes(root: string): Promise<MapHashes> {
  const { owners, problems } = await openBoardMaps(root);
  const names = new Map<string, string[]>();
  const read = new Set<string>();
  const unread = new Set<string>();
  const notes: string[] = [];
  const bad = [...problems];
  for (const { owner, path, folder } of owners) {
    const check = await checkMaps(folder, path);
    bad.push(...check.problems);
    for (const { file } of check.problems) {
      const id = file.startsWith(`${path}/`) ? idOfFile(file.slice(path.length + 1)) : null;
      if (id !== null) unread.add(nameOf({ owner, id }));
    }
    for (const { id, map } of check.maps) {
      const name = nameOf({ owner, id });
      read.add(name);
      const room = layMap(map, name);
      if (room.definition.score !== 'time') {
        notes.push(SYNC_TEXT.noClock(name));
        continue;
      }
      const hash = mapHash(room);
      names.set(hash, [...(names.get(hash) ?? []), name]);
    }
  }
  return { names, read, unread, folders: owners.map(({ owner }) => owner), notes, problems: bad.map(({ file, messages }) => [file, ...messages].join('\n  ')) };
}
