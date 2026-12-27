import type { MapFile } from '../../../lib/map-file/map-file.types';
import { MODES } from '../../../lib/room/room.config';
import { button, el } from '../../../utils/dom';
import { MODE_NAMES } from '../map-settings/map-settings.config';
import { FIRST_TEXT, MODE_NOTES } from './first-map.config';

/** For a project without a map. Gives back why it could not be made, or null. */
export function buildFirstMap(onMake: (title: string, mode: MapFile['mode']) => Promise<string | null>): HTMLElement {
  const name = el('input', 'ed-input');
  name.id = 'editor-first-name';
  name.value = FIRST_TEXT.usual;
  const label = el('label', 'ed-label', FIRST_TEXT.name);
  label.htmlFor = name.id;
  const problem = el('p', 'ed-problem');
  problem.role = 'alert';
  const choices = MODES.map((mode, index) => {
    const radio = el('input', '');
    radio.type = 'radio';
    radio.name = 'mode';
    radio.value = mode;
    radio.checked = index === 0;
    return { mode, radio, node: el('label', 'ed-mode', radio, el('b', '', MODE_NAMES[mode]), el('span', '', MODE_NOTES[mode])) };
  });
  const modes = el('fieldset', '', el('legend', 'ed-label', FIRST_TEXT.modes), ...choices.map(({ node }) => node));
  const make = button('ed-button ed-play', FIRST_TEXT.make, () => {
    const { mode = 'bhop' } = choices.find(({ radio }) => radio.checked) ?? {};
    void onMake(name.value.trim(), mode).then((trouble) => {
      problem.textContent = trouble;
    });
  });
  return el('main', 'ed-first', el('h1', '', FIRST_TEXT.title), el('p', '', FIRST_TEXT.lead), label, name, modes, make, problem);
}
