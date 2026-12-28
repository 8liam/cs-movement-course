import type { MapFile } from '../map-file/map-file.types';
import { readMap } from '../map-file/read-map';
import type { FileNote } from '../map-store/map-store.schema';
import { MAPS_FOLDER, MAP_FOLDER_TEXT } from './map-folder.config';
import type { MapFolder } from './map-folder.types';
import { idOfFile } from './map-id';

export interface GoodMap {
  readonly id: string;
  readonly map: MapFile;
}

export interface MapsCheck {
  readonly maps: readonly GoodMap[];
  readonly problems: readonly FileNote[];
  readonly warnings: readonly FileNote[];
}

/** Reads every map of a project and says what is wrong with each. `path` is where the folder is, for the messages. */
export async function checkMaps(folder: MapFolder, path: string = MAPS_FOLDER): Promise<MapsCheck> {
  const maps: GoodMap[] = [];
  const problems: FileNote[] = [];
  const warnings: FileNote[] = [];
  const list = await folder.list();
  if (!list.ok) {
    return { maps, warnings, problems: [{ file: path, messages: list.reason === 'refused' ? list.messages : [] }] };
  }
  for (const name of await folder.files()) {
    const file = `${path}/${name}`;
    const id = idOfFile(name);
    if (id === null) {
      problems.push({ file, messages: [MAP_FOLDER_TEXT.fileName] });
      continue;
    }
    const loaded = await folder.load(id);
    if (!loaded.ok) {
      // A file that went away in the meantime has nothing wrong with it.
      if (loaded.reason === 'refused') problems.push({ file, messages: loaded.messages });
      continue;
    }
    const reading = readMap(loaded.value.text);
    if (!reading.ok) {
      problems.push({ file, messages: reading.problems.map(({ message }) => message) });
      continue;
    }
    maps.push({ id, map: reading.map });
    if (reading.warnings.length > 0) warnings.push({ file, messages: reading.warnings.map(({ message }) => message) });
  }
  return { maps, problems, warnings };
}
