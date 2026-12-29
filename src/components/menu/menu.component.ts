import type { BuiltRoom } from '../../lib/map/map.types';
import type { RoomId } from '../../lib/room/room.types';
import { button, el } from '../../utils/dom';
import { score } from '../../utils/format';
import { DRAWER_ID, KINDS, MENU_TEXT } from './menu.config';
import type { MenuCell, MenuOptions } from './menu.types';

function roomCell(room: BuiltRoom, { pictureOf, handlers }: MenuOptions): MenuCell {
  const { id, title, goal } = room.definition;
  const best = el('span', 'best');
  const enter = button('enter', '', () => handlers.onRoom(id));
  enter.append(pictureOf(id), el('span', 'tag', el('b', '', title), best));
  enter.title = goal ?? title;
  return { id, node: el('section', 'cell', enter), best, room };
}

function messageLine(): HTMLElement {
  const line = el('p', 'message');
  line.role = 'status';
  return line;
}

/** The paused screen: a panel over the map, and a picture of every map when there are several. */
export class Menu {
  readonly root: HTMLElement;
  private readonly play: HTMLButtonElement;
  private readonly settings: HTMLButtonElement;
  private readonly toHub: HTMLButtonElement;
  private readonly close: HTMLButtonElement;
  private readonly drawer: HTMLElement;
  private readonly message = messageLine();
  private readonly playMessage = messageLine();
  private readonly cells: readonly MenuCell[];
  private readonly heading: HTMLElement;
  private readonly by = el('p', 'start-by');
  private readonly lead = el('p');
  /** Where a player starts: the hub, or the only map there is. It has the title of the course. */
  private readonly first: BuiltRoom;
  private readonly title: string;
  private room: BuiltRoom;

  constructor(options: MenuOptions) {
    const { title, rooms: [first, ...others], settingsPanel, sentPanel, runPanel, boardPanel, runOpener, handlers } = options;
    if (first === undefined) throw new Error('A menu needs at least one room.');
    this.first = first;
    this.room = first;
    this.title = title;
    this.play = button('button button-main play', MENU_TEXT.play, handlers.onPlay);
    this.settings = button('button', MENU_TEXT.settings, () => this.showDrawer(this.drawer.hidden !== false));
    this.settings.setAttribute('aria-controls', DRAWER_ID);
    this.toHub = button('button', MENU_TEXT.hub, () => handlers.onRoom(first.definition.id));
    this.close = button('button', MENU_TEXT.close, () => this.showDrawer(false));
    this.cells = others.map((room) => roomCell(room, options));
    this.drawer = el('aside', 'drawer', el('header', '', el('h2', '', MENU_TEXT.settings), this.close), settingsPanel);
    this.drawer.id = DRAWER_ID;
    this.drawer.ariaLabel = MENU_TEXT.settings;
    this.heading = el('h1', '', title);
    const start = el(
      'section',
      'start',
      el(
        'div',
        'start-parts',
        el('header', 'start-head', this.heading, this.by, this.lead),
        el('div', 'actions', this.play, this.playMessage, el('div', 'actions-more', this.toHub, this.settings)),
        sentPanel,
        runPanel,
        boardPanel,
        runOpener,
      ),
      this.message,
    );
    this.root = el('main', 'menu', start, this.drawer);
    if (this.cells.length > 0) start.after(el('div', 'rooms', ...this.cells.map(({ node }) => node)));
    this.root.addEventListener('keydown', (event) => {
      this.root.classList.remove('is-fresh');
      if (event.code !== 'Escape' || this.drawer.hidden) return;
      event.preventDefault();
      this.showDrawer(false);
    });
    this.showDrawer(false);
  }

  show(currentRoom: RoomId, bestOf: (room: BuiltRoom) => number | undefined): void {
    for (const { id, node, best: label, room } of this.cells) {
      node.classList.toggle('on', id === currentRoom);
      const value = bestOf(room);
      label.textContent = value === undefined ? '' : score(value, room.definition.score);
    }
    this.room = this.cells.find(({ id }) => id === currentRoom)?.room ?? this.first;
    const isFirst = this.room === this.first;
    const { title, goal = '' } = this.room.definition;
    this.heading.textContent = isFirst ? this.title : title;
    this.lead.textContent = goal;
    this.lead.hidden = goal === '';
    this.toHub.hidden = isFirst;
    this.showAuthor(null);
    this.root.hidden = false;
    this.root.classList.add('is-fresh');
    this.play.focus({ preventScroll: true });
  }

  /** Null as long as nobody knows who made this map. */
  showAuthor(author: string | null): void {
    const { mode } = this.room.definition;
    this.by.hidden = mode === undefined && author === null;
    this.by.textContent = KINDS[mode ?? 'none'] + (author === null ? '' : MENU_TEXT.by(author));
  }

  hide(): void {
    this.root.hidden = true;
    this.showDrawer(false);
    this.play.textContent = MENU_TEXT.resume;
    this.say('');
  }

  /** At the edge of the panel, where it is in sight wherever somebody has scrolled to. */
  say(message: string): void {
    this.message.textContent = message;
    this.playMessage.textContent = '';
  }

  /** For what keeps the game from starting. */
  sayAtPlay(message: string): void {
    this.say('');
    this.playMessage.textContent = message;
  }

  private showDrawer(isOpen: boolean): void {
    const wasOpen = !this.drawer.hidden;
    this.drawer.hidden = !isOpen;
    this.settings.ariaExpanded = `${isOpen}`;
    if (isOpen) this.close.focus({ preventScroll: true });
    else if (wasOpen && !this.root.hidden) this.settings.focus({ preventScroll: true });
  }
}
