import { BOARD_BRANCH } from '../../board/board-file.config';
import { nameOf } from '../../board/board-map';
import type { BoardMap } from '../../board/board-map';
import { FORM_ADDRESS_LIMIT, SITE_ADDRESS } from '../../board/board-source.config';
import { MAPS_FOLDER, MAP_EXTENSION } from '../map-folder/map-folder.config';
import { MAP_SITE } from './publish.config';

/** new: GitHub makes the file. update: it is there, and its text is replaced on its own page. */
export type PublishWay = 'new' | 'update';

export interface PublishPage {
  readonly way: PublishWay;
  readonly address: string;
  /** Is the text of the map in the address? It has to be pasted otherwise. */
  readonly hasFile: boolean;
}

/** Where the file is in the repository. */
export function pathOf(map: BoardMap): string {
  return `${MAPS_FOLDER}/${nameOf(map)}${MAP_EXTENSION}`;
}

/** As in a form. Colons and commas are left as they are, which any address may have and a map is full of. */
function encode(text: string): string {
  return new URLSearchParams({ '': text }).toString().slice(1).replaceAll('%3A', ':').replaceAll('%2C', ',').replaceAll('%2F', '/');
}

/** The page on GitHub that takes the map. For somebody who may not write there, GitHub makes a copy of the repository first. */
export function publishPage(repository: string, map: BoardMap, text: string, way: PublishWay): PublishPage {
  const root = `${SITE_ADDRESS}/${repository}`;
  // The page for a file that is there takes no text from an address.
  if (way === 'update') return { way, address: `${root}/edit/${BOARD_BRANCH}/${pathOf(map)}`, hasFile: false };
  // The folder is in the name and not in the path, because it may not be there yet.
  const address = `${root}/new/${BOARD_BRANCH}?filename=${encode(pathOf(map))}`;
  const whole = `${address}&value=${encode(text)}`;
  return whole.length <= FORM_ADDRESS_LIMIT ? { way, address: whole, hasFile: true } : { way, address, hasFile: false };
}

/** Does the site with a page for every map show the maps of this repository? */
export function isOnSite(repository: string): boolean {
  return repository.toLowerCase() === MAP_SITE.repository.toLowerCase();
}

/** Where the map can be seen once it is merged: played on the site, or else as a file on GitHub. */
export function mapAddress(repository: string, map: BoardMap): string {
  return isOnSite(repository) ? `${MAP_SITE.address}/${nameOf(map)}` : `${SITE_ADDRESS}/${repository}/blob/${BOARD_BRANCH}/${pathOf(map)}`;
}

/** Everything this person sent there. */
export function pullsAddress(repository: string, login: string): string {
  return `${SITE_ADDRESS}/${repository}/pulls?${new URLSearchParams({ q: `is:pr author:${login}` }).toString()}`;
}
