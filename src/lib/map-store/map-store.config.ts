import { LIMITS } from '../map-file/map-file.config';

/** Where the development server keeps maps. A build has nothing at this address. */
export const MAPS_ENDPOINT = '/__cs-movement-course/maps';
/** Holds the secret that the development server made when it started. */
export const TOKEN_HEADER = 'x-cs-movement-course-token';
export const JSON_TYPE = 'application/json';

export const STORE_EVENTS = {
  /** A map file came, changed or went. */
  map: 'cs-movement-course:map',
  /** What is wrong with the files may be something else now. */
  problems: 'cs-movement-course:problems',
} as const;

/**
 * Bytes in one request. As a string in JSON a map takes at most twice its size, when every character of it
 * is a quote or the end of a line. The rest is for the ids around it.
 */
export const REQUEST_LIMIT = 2 * LIMITS.file + 4096;

export const HTTP_STORE_TEXT = {
  tooLarge: `The map is too large to save. A map can have ${LIMITS.file} bytes.`,
} as const;
