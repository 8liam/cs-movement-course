import type { RoomDefinition, RoomId } from '../../lib/room/room.types';
import { HUB_SIGNS } from '../../lib/hub/hub.config';
import { button, el } from '../../utils/dom';
import { VIEWER_TEXT } from './viewer.config';

/** All maps of a course, one under the other. */
export class MapList {
  readonly root: HTMLElement;
  private readonly message = el('p', 'viewer-list-message');

  constructor(title: string, maps: readonly RoomDefinition[], onPick: (id: RoomId) => void) {
    this.message.role = 'status';
    const items = maps.map(({ id, title: name, mode }) => {
      const node = button('viewer-map', '', () => onPick(id));
      node.append(el('b', '', name), el('span', '', HUB_SIGNS[mode ?? 'none']));
      return el('li', '', node);
    });
    this.root = el('main', 'viewer-list', el('h1', '', title), el('p', '', VIEWER_TEXT.pick), this.message, el('ul', '', ...items), el('p', 'viewer-note', VIEWER_TEXT.needs));
    this.root.hidden = true;
  }

  show(message = ''): void {
    this.message.textContent = message;
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
