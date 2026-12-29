import type { MapFile } from '../../../lib/map-file/map-file.types';
import { el } from '../../../utils/dom';
import { NewMapForm } from '../new-map/new-map.component';
import { NEW_MAP_TEXT } from '../new-map/new-map.config';
import { FIRST_TEXT } from './first-map.config';

/** For a project without a map. `onMake` gives back why it could not be made, or null. */
export function buildFirstMap(onMake: (title: string, mode: MapFile['mode']) => Promise<string | null>): HTMLElement {
  const { nodes } = new NewMapForm(NEW_MAP_TEXT.usual, onMake);
  return el('main', 'ed-first', el('header', '', el('h1', '', FIRST_TEXT.title), el('p', '', FIRST_TEXT.lead)), el('div', 'ed-new-map', ...nodes));
}
