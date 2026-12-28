import { DEVICE_NAMES, LIMITS } from '../lib/map-file/map-file.config';
import { isMapId } from '../lib/map-file/read-map';
import { BOARD_LIMITS, LOGIN_PATTERN } from './board-file.config';

/**
 * A map in a board repository. It belongs to a person, so two people can both have one called `long-bend`. The
 * file is `maps/<owner>/<id>.json`, and everywhere else its name is `<owner>/<id>`.
 */
export interface BoardMap {
  readonly owner: string;
  readonly id: string;
}

const BETWEEN = '/';
/** The most characters that a name can have. */
export const LONGEST_NAME = BOARD_LIMITS.login + BETWEEN.length + LIMITS.id;

/**
 * The folder of a person, or null for a name that can not be one. GitHub sees no difference between `Some-One`
 * and `some-one`, and neither do the disks of many computers, so it is in lower case.
 */
export function ownerOf(login: string): string | null {
  const owner = login.toLowerCase();
  return LOGIN_PATTERN.test(login) && login.length <= BOARD_LIMITS.login && !DEVICE_NAMES.test(owner) ? owner : null;
}

export function nameOf({ owner, id }: BoardMap): string {
  return owner + BETWEEN + id;
}

/** Null for everything that is not exactly the name of a map with its owner. */
export function readName(name: string): BoardMap | null {
  const [owner = '', id = '', ...more] = name.split(BETWEEN);
  return more.length === 0 && ownerOf(owner) === owner && isMapId(id) ? { owner, id } : null;
}
