import type { ShelfEntry } from '../../../lib/editor/map-shelf';
import { freshTitle } from '../../../lib/editor/map-shelf';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { button, el } from '../../../utils/dom';
import { Flyout } from '../flyout/flyout.component';
import { MODE_NAMES } from '../map-settings/map-settings.config';
import { NewMapForm } from '../new-map/new-map.component';
import { NEW_MAP_TEXT } from '../new-map/new-map.config';
import { MAP_LIST_TEXT } from './map-list.config';

type Outcome = Promise<string | null>;

/** Each gives back why it did not work, or null. */
export interface MapListHandlers {
  readonly list: () => Promise<readonly ShelfEntry[] | null>;
  readonly open: (id: string) => Outcome;
  readonly make: (title: string, mode: MapFile['mode']) => Outcome;
  readonly copy: (id: string) => Outcome;
  readonly rename: (id: string, title: string) => Outcome;
  readonly remove: (id: string) => Outcome;
}

/** All maps of the project, to open, make, copy, rename and delete them. */
export class MapList {
  readonly root: HTMLElement;
  private readonly current: string;
  private readonly handlers: MapListHandlers;
  private readonly flyout: Flyout;
  private readonly problem = el('p', 'ed-problem');
  private entries: readonly ShelfEntry[] = [];

  constructor(current: string, handlers: MapListHandlers) {
    this.current = current;
    this.handlers = handlers;
    this.problem.role = 'alert';
    this.flyout = new Flyout({ name: MAP_LIST_TEXT.open, onOpen: () => void this.refresh() });
    this.flyout.box.ariaLabel = MAP_LIST_TEXT.label;
    this.root = this.flyout.root;
  }

  dispose(): void {
    this.flyout.dispose();
  }

  private async refresh(): Promise<void> {
    if (this.entries.length === 0) this.put(el('p', 'ed-empty', MAP_LIST_TEXT.loading));
    const entries = await this.handlers.list();
    if (entries === null) {
      this.put(el('p', 'ed-problem', MAP_LIST_TEXT.offline));
      return;
    }
    this.entries = entries;
    this.showList();
  }

  private put(...nodes: readonly HTMLElement[]): void {
    this.problem.textContent = null;
    this.flyout.box.replaceChildren(...nodes, this.problem);
  }

  private showList(): void {
    const fresh = button('ed-button', MAP_LIST_TEXT.fresh, () => this.showForm());
    this.put(el('ul', 'ed-maps', ...this.entries.map((entry) => this.row(entry))), el('div', 'ed-actions', fresh));
  }

  private row(entry: ShelfEntry): HTMLElement {
    const { id, title, mode } = entry;
    const { open, copy, remove } = this.handlers;
    const name = button('ed-map', '', () => {
      if (id === this.current) this.flyout.show(false);
      else this.do(open(id));
    });
    name.append(el('b', '', title ?? id), el('small', '', mode === null ? MAP_LIST_TEXT.broken : `${MODE_NAMES[mode]}, ${id}`));
    if (id === this.current) name.setAttribute('aria-current', 'true');
    const node = el('li', '', name);
    const small = (text: string, act: () => void): HTMLButtonElement => {
      const made = button('ed-button', text, act);
      made.ariaLabel = MAP_LIST_TEXT.of(text, title ?? id);
      return made;
    };
    // The text of a file with errors has to be mended before anything can be done with what is in it.
    if (title !== null) node.append(small(MAP_LIST_TEXT.copy, () => this.do(copy(id))), small(MAP_LIST_TEXT.rename, () => this.showRename(node, id, title)));
    node.append(small(MAP_LIST_TEXT.remove, () => this.do(remove(id))));
    return node;
  }

  private showRename(row: HTMLElement, id: string, title: string): void {
    const input = el('input', 'ed-input');
    input.value = title;
    input.ariaLabel = MAP_LIST_TEXT.newName;
    const take = (): void => this.do(this.handlers.rename(id, input.value));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') take();
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      this.showList();
    });
    row.replaceChildren(input, button('ed-button ed-play', MAP_LIST_TEXT.rename, take), button('ed-button', MAP_LIST_TEXT.back, () => this.showList()));
    input.select();
  }

  private showForm(): void {
    const form = new NewMapForm(freshTitle(NEW_MAP_TEXT.usual, this.entries.map(({ title }) => title)), this.handlers.make, button('ed-button', MAP_LIST_TEXT.back, () => this.showList()));
    this.put(el('h2', '', MAP_LIST_TEXT.fresh), el('div', 'ed-new-map', ...form.nodes));
    form.name.select();
  }

  /** When another map was opened, all of this is gone by then. */
  private do(outcome: Outcome): void {
    void outcome.then(async (trouble) => {
      if (trouble === null) await this.refresh();
      else this.problem.textContent = trouble;
    });
  }
}
