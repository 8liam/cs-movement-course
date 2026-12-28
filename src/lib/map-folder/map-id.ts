import { DEVICE_NAMES } from '../map-file/map-file.config';
import { isMapId } from '../map-file/read-map';
import { MAP_EXTENSION, MAP_FOLDER_TEXT } from './map-folder.config';

/** Why a map can not have this id, or null when it can. */
export function idProblem(id: string): string | null {
  if (!isMapId(id)) return MAP_FOLDER_TEXT.id(id);
  return DEVICE_NAMES.test(id) ? MAP_FOLDER_TEXT.device(id) : null;
}

/** The id that goes with the name of a file, or null when no map can have that name. */
export function idOfFile(name: string): string | null {
  if (!name.endsWith(MAP_EXTENSION)) return null;
  const id = name.slice(0, -MAP_EXTENSION.length);
  return idProblem(id) === null ? id : null;
}
