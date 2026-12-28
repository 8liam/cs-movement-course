import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { openMapFolder } from '../lib/map-folder/map-folder';
import { MAPS_FOLDER, MAP_EXTENSION, MAP_FOLDER_TEXT } from '../lib/map-folder/map-folder.config';
import type { MapFolder } from '../lib/map-folder/map-folder.types';
import type { FileNote } from '../lib/map-store/map-store.schema';
import { OWNER_TEXT } from './board.config';
import { ownerOf } from './board-map';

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
