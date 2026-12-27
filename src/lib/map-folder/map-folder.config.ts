import { LIMITS } from '../map-file/map-file.config';

/** The folder of a project that holds its maps. */
export const MAPS_FOLDER = 'maps';
/** Removed maps go here, inside the folder of the maps. */
export const TRASH_FOLDER = '.trash';
export const MAP_EXTENSION = '.json';

/** Windows keeps these names for devices, with any extension. A project may be opened there later. */
export const DEVICE_NAMES = /^(?:con|prn|aux|nul|com\d|lpt\d)$/;

/** Windows refuses to replace a file for the moment another program looks at it. */
export const REPLACE_RETRY = { times: 10, wait: 30, codes: ['EPERM', 'EACCES', 'EBUSY'] } as const;

export const MAP_FOLDER_TEXT = {
  id: (id: string) =>
    `"${id.slice(0, LIMITS.id)}" cannot be the name of a map. It has to be made of lower case letters, digits and hyphens, with at most ${LIMITS.id} of them, and "hub" is taken.`,
  device: (id: string) => `"${id}" cannot be the name of a map, because Windows keeps that name for itself.`,
  fileName: 'The file needs another name: lower case letters, digits and hyphens, and then .json. "hub" is taken.',
  folderLink: `The folder ${MAPS_FOLDER} is a link to another place, so nothing in it is read or changed. Put a real folder there.`,
  folderFile: `${MAPS_FOLDER} is not a folder. Put a folder with that name there.`,
  trashLink: `The folder ${MAPS_FOLDER}/${TRASH_FOLDER} is a link or a file, so nothing was removed. Delete it and try again.`,
  fileLink: 'This is a link to another place or no plain file. Put the file itself here.',
  size: (bytes: number) => `The file is too large. It has ${bytes} bytes, and a map can have ${LIMITS.file}.`,
} as const;
