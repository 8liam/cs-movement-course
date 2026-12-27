import type { BuiltRoom } from '../../lib/map/map.types';
import type { RoomId } from '../../lib/room/room.types';
import type { Saved } from '../../lib/storage/storage';
import { el } from '../../utils/dom';
import { score } from '../../utils/format';
import { CONTROLS, DRAWER_ID, HUB_CONTROL, MENU_TEXT } from './menu.config';
import type { MenuCell, MenuOptions } from './menu.types';

function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function roomCell(room: BuiltRoom, { pictureOf, handlers }: MenuOptions): MenuCell {
  const { id, title, goal = '' } = room.definition;
  const best = el('span', 'best');
  const enter = button('enter', '', () => handlers.onRoom(id));
  enter.append(pictureOf(id), el('span', 'tag', el('b', '', title), el('span', 'goal', goal)), best);
  return { id, node: el('section', 'cell', enter), best, room };
}

/** The paused screen: the title, and a picture of every map when there are several. */
export class Menu {
  readonly root: HTMLElement;
  private readonly play: HTMLButtonElement;
  private readonly settings: HTMLButtonElement;
  private readonly close: HTMLButtonElement;
  private readonly drawer: HTMLElement;
  private readonly message = el('p', 'message');
  private readonly cells: readonly MenuCell[];

  constructor(options: MenuOptions) {
    const { title, rooms: [first, ...others], pictureOf, settingsPanel, handlers } = options;
    if (first === undefined) throw new Error('A menu needs at least one room.');
    this.play = button('play', MENU_TEXT.play, handlers.onPlay);
    this.settings = button('quiet', MENU_TEXT.settings, () => this.showDrawer(this.drawer.hidden !== false));
    this.settings.setAttribute('aria-controls', DRAWER_ID);
    this.close = button('quiet', MENU_TEXT.close, () => this.showDrawer(false));
    this.message.role = 'status';
    this.cells = others.map((room) => roomCell(room, options));
    const hasHub = others.length > 0;
    const controls = hasHub ? [...CONTROLS, HUB_CONTROL] : CONTROLS;
    this.drawer = el(
      'aside',
      'drawer',
      this.close,
      settingsPanel,
      el(
        'section',
        'controls',
        el('h2', '', MENU_TEXT.controls),
        el('dl', '', ...controls.flatMap(([keys, does]) => [el('dt', '', keys), el('dd', '', does)])),
      ),
    );
    this.drawer.id = DRAWER_ID;
    this.drawer.ariaLabel = MENU_TEXT.settings;
    const { id, goal = '' } = first.definition;
    const toHub = !hasHub ? [] : [button('quiet', MENU_TEXT.hub, () => handlers.onRoom(id))];
    const header = el(
      'header',
      'cell title',
      pictureOf(id),
      el(
        'div',
        'sheet',
        el('h1', '', title),
        el('p', 'lead', goal),
        el('div', 'actions', this.play, ...toHub, this.settings),
        this.message,
      ),
    );
    this.root = el('main', 'menu', header, this.drawer);
    if (this.cells.length > 0) header.after(el('div', 'rooms', ...this.cells.map(({ node }) => node)));
    this.root.addEventListener('keydown', (event) => {
      if (event.code !== 'Escape' || this.drawer.hidden) return;
      event.preventDefault();
      this.showDrawer(false);
    });
    this.showDrawer(false);
  }

  show(currentRoom: RoomId, best: Saved['best']): void {
    for (const { id, node, best: label, room } of this.cells) {
      node.classList.toggle('on', id === currentRoom);
      const value = best[id];
      label.textContent = value === undefined ? '' : score(value, room.definition.score);
    }
    this.root.hidden = false;
    this.play.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.hidden = true;
    this.showDrawer(false);
    this.play.textContent = MENU_TEXT.resume;
    this.say('');
  }

  say(message: string): void {
    this.message.textContent = message;
  }

  private showDrawer(isOpen: boolean): void {
    const wasOpen = !this.drawer.hidden;
    this.drawer.hidden = !isOpen;
    this.settings.ariaExpanded = `${isOpen}`;
    if (isOpen) this.close.focus({ preventScroll: true });
    else if (wasOpen && !this.root.hidden) this.settings.focus({ preventScroll: true });
  }
}
