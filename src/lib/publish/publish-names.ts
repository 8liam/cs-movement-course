import { ownerOf } from '../../board/board-map';
import { ID_PATTERN, LIMITS } from '../map-file/map-file.config';
import { MAP_EXTENSION } from '../map-folder/map-folder.config';
import { idProblem } from '../map-folder/map-id';
import { GITHUB_LOGIN, GITHUB_LOGIN_LENGTH, NAME_TEXT } from './publish.config';

/** What somebody typed or pasted as their name on GitHub: `@Some-One` and the address of their page are fine too. */
export function cleanLogin(typed: string): string {
  return typed.trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^@/, '').replace(/\/$/, '').toLowerCase();
}

/** `Night-Surf.json` is `night-surf`. */
export function cleanName(typed: string): string {
  const name = typed.trim().toLowerCase();
  return name.endsWith(MAP_EXTENSION) ? name.slice(0, -MAP_EXTENSION.length) : name;
}

/** Why this can not be a name on GitHub with maps, or null when it can. */
export function loginProblem(login: string): string | null {
  if (login === '') return NAME_TEXT.noLogin;
  if (!GITHUB_LOGIN.test(login) || login.length > GITHUB_LOGIN_LENGTH) return NAME_TEXT.login;
  return ownerOf(login) === null ? NAME_TEXT.loginDevice : null;
}

/** Why the maps repository would not take a file with this name, or null when it does. */
export function nameProblem(name: string): string | null {
  if (name === '') return NAME_TEXT.noName;
  if (!ID_PATTERN.test(name) || name.length > LIMITS.id) return NAME_TEXT.name;
  return idProblem(name) === null ? null : NAME_TEXT.nameTaken;
}
