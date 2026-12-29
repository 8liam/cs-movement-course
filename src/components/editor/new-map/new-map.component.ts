import type { MapFile } from '../../../lib/map-file/map-file.types';
import { MODES } from '../../../lib/room/room.config';
import { button, el } from '../../../utils/dom';
import { MODE_NAMES } from '../map-settings/map-settings.config';
import { MODE_NOTES, NEW_MAP_TEXT } from './new-map.config';

let count = 0;

/** A name and a mode for a new map. */
export class NewMapForm {
  readonly nodes: readonly HTMLElement[];
  readonly name = el('input', 'ed-input');

  /** `onMake` gives back why it could not be made, or null. `beside` goes next to the button. */
  constructor(title: string, onMake: (title: string, mode: MapFile['mode']) => Promise<string | null>, ...beside: readonly HTMLElement[]) {
    const { name } = this;
    const id = `editor-new-map-${++count}`;
    name.id = id;
    name.value = title;
    name.autocomplete = 'off';
    const label = el('label', 'ed-label', NEW_MAP_TEXT.name);
    label.htmlFor = id;
    const problem = el('p', 'ed-problem');
    problem.role = 'alert';
    const choices = MODES.map((mode, index) => {
      const radio = el('input', '');
      radio.type = 'radio';
      radio.name = `${id}-mode`;
      radio.value = mode;
      radio.checked = index === 0;
      return { mode, radio, node: el('label', 'ed-mode', radio, el('b', '', MODE_NAMES[mode]), el('span', '', MODE_NOTES[mode])) };
    });
    const modes = el('fieldset', '', el('legend', 'ed-label', NEW_MAP_TEXT.modes), ...choices.map(({ node }) => node));
    const make = button('ed-button ed-play', NEW_MAP_TEXT.make, () => {
      const { mode = 'bhop' } = choices.find(({ radio }) => radio.checked) ?? {};
      make.disabled = true;
      void onMake(name.value.trim(), mode).then((trouble) => {
        make.disabled = false;
        problem.textContent = trouble;
      });
    });
    name.addEventListener('keydown', ({ key }) => {
      if (key === 'Enter') make.click();
    });
    this.nodes = [label, name, modes, el('div', 'ed-actions', make, ...beside), problem];
  }
}
