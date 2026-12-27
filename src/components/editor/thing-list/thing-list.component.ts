import type { Thing, ThingKey } from '../../../lib/editor/editor.types';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { keyOf, nameOf, thingsOf } from '../../../lib/editor/things';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { button, el } from '../../../utils/dom';
import { ICONS, LIST_TEXT, ROW_HEIGHT, SPARE_ROWS } from './thing-list.config';

const SVG = 'http://www.w3.org/2000/svg';

function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(SVG, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
}

function kindOf(thing: Thing): string {
  if (thing.kind === 'part') return thing.item.type === 'hull' ? 'shape' : thing.item.type;
  if (thing.kind === 'zone') return `${thing.item.type} zone`;
  return thing.kind === 'sign' ? 'text' : '';
}

/** A sign without a name is known by what it says. */
function labelOf(thing: Thing): string {
  if (thing.kind === 'sign' && thing.item.name === undefined) return thing.item.text.replaceAll('\n', ' ');
  return nameOf(thing);
}

interface Row {
  readonly key: ThingKey;
  readonly label: string;
  readonly kind: string;
}

/** Everything in the map by name, to find it, select it, hide it and lock it. One control for the keyboard: arrows go up and down in it. */
export class ThingList {
  readonly root: HTMLElement;
  private readonly editor: MapEditor;
  private readonly onNote: (note: string | null) => void;
  private readonly search = el('input', 'ed-input');
  private readonly total = el('span', 'ed-count');
  private readonly scroller = el('div', 'ed-list');
  private readonly room = el('div', 'ed-list-room');
  private readonly nothing = el('p', 'ed-empty', LIST_TEXT.none);
  private rows: readonly Row[] = [];
  private map: MapFile | null = null;
  /** The row that Shift goes on from, and that the arrows leave. */
  private last: ThingKey | null = null;

  constructor(editor: MapEditor, onNote: (note: string | null) => void) {
    this.editor = editor;
    this.onNote = onNote;
    this.search.type = 'search';
    this.search.placeholder = LIST_TEXT.find;
    this.search.setAttribute('aria-label', LIST_TEXT.find);
    this.search.autocomplete = 'off';
    this.search.addEventListener('input', () => this.fill());
    this.scroller.tabIndex = 0;
    this.scroller.role = 'listbox';
    this.scroller.ariaLabel = LIST_TEXT.title;
    this.scroller.ariaMultiSelectable = 'true';
    this.scroller.append(this.room);
    this.scroller.addEventListener('scroll', () => this.draw(), { passive: true });
    this.scroller.addEventListener('keydown', (event) => this.onKey(event));
    new ResizeObserver(() => this.draw()).observe(this.scroller);
    this.nothing.hidden = true;
    this.root = el('section', 'ed-panel ed-things', el('h2', '', LIST_TEXT.title, this.total), this.search, this.scroller, this.nothing);
    this.root.setAttribute('aria-label', LIST_TEXT.title);
    this.show();
  }

  /** While something is dragged no name changes, so it waits. */
  show(): void {
    const { map, isDragging } = this.editor;
    if (isDragging) return;
    if (map !== this.map) {
      this.map = map;
      this.fill();
    } else this.draw();
  }

  /** Brings what is selected into sight, when it was selected somewhere else. */
  reveal(): void {
    const [first] = this.editor.selection;
    const index = this.rows.findIndex(({ key }) => key === first);
    if (index < 0 || this.scroller.contains(document.activeElement)) return;
    this.scrollTo(index);
  }

  private fill(): void {
    const words = this.search.value.trim().toLowerCase();
    const things = [...thingsOf(this.editor.map).values()];
    this.rows = things.flatMap((thing) => {
      const row: Row = { key: keyOf(thing), label: labelOf(thing), kind: kindOf(thing) };
      return words === '' || `${row.label} ${row.key} ${row.kind}`.toLowerCase().includes(words) ? [row] : [];
    });
    this.total.textContent = LIST_TEXT.count(this.rows.length, things.length);
    this.nothing.hidden = this.rows.length > 0;
    this.scroller.hidden = this.rows.length === 0;
    this.room.style.height = `${this.rows.length * ROW_HEIGHT}px`;
    this.draw();
  }

  private draw(): void {
    const { scrollTop, clientHeight } = this.scroller;
    const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - SPARE_ROWS);
    const last = Math.ceil((scrollTop + clientHeight) / ROW_HEIGHT) + SPARE_ROWS;
    this.room.replaceChildren(...this.rows.slice(first, last).map((row, index) => this.row(row, first + index)));
    const active = this.last === null ? null : document.getElementById(this.idOf(this.last));
    if (active === null) this.scroller.removeAttribute('aria-activedescendant');
    else this.scroller.setAttribute('aria-activedescendant', active.id);
  }

  private idOf(key: ThingKey): string {
    return `editor-thing-${key}`;
  }

  private row({ key, label, kind }: Row, index: number): HTMLElement {
    const { editor } = this;
    const [isHidden, isLocked, isSelected] = [editor.hidden.has(key), editor.locked.has(key), editor.selection.has(key)];
    const small = (name: string, path: string, isOn: boolean, act: () => void): HTMLButtonElement => {
      const node = button(isOn ? 'ed-mark on' : 'ed-mark', '', act);
      // The keys for these work on whatever is selected, so the list stays one stop for the keyboard.
      node.tabIndex = -1;
      node.title = name;
      node.ariaLabel = `${name} ${label}`;
      node.append(icon(path));
      return node;
    };
    const state = [isHidden ? LIST_TEXT.hidden : '', isLocked ? LIST_TEXT.locked : ''].filter((word) => word !== '');
    const name = el('span', 'ed-name', label);
    const node = el(
      'div', 'ed-row', name, el('span', 'ed-kind', kind),
      small(isHidden ? LIST_TEXT.show : LIST_TEXT.hide, ICONS.eye, isHidden, () => editor.hide([key], !isHidden)),
      small(isLocked ? LIST_TEXT.unlock : LIST_TEXT.lock, isLocked ? ICONS.lock : ICONS.open, isLocked, () => editor.lock([key], !isLocked)),
    );
    node.id = this.idOf(key);
    node.role = 'option';
    node.ariaSelected = String(isSelected);
    node.ariaLabel = [label, kind, ...state].filter((word) => word !== '').join(', ');
    node.classList.toggle('on', isSelected);
    node.classList.toggle('is-hidden', isHidden);
    node.style.top = `${index * ROW_HEIGHT}px`;
    node.addEventListener('mousedown', (event) => {
      if (event.target instanceof Element && event.target.closest('button') !== null) return;
      this.pick(index, event);
    });
    node.addEventListener('pointerenter', () => this.onNote(label === key || kind === '' ? null : `${label}, id ${key}`));
    node.addEventListener('pointerleave', () => this.onNote(null));
    return node;
  }

  private pick(index: number, { shiftKey, ctrlKey, metaKey }: MouseEvent | KeyboardEvent): void {
    const row = this.rows[index];
    if (row === undefined) return;
    const from = this.rows.findIndex(({ key }) => key === this.last);
    if (shiftKey && from >= 0) {
      const keys = this.rows.slice(Math.min(from, index), Math.max(from, index) + 1).map(({ key }) => key);
      this.editor.select(new Set([...this.editor.selection, ...keys]));
    } else if (ctrlKey || metaKey) this.editor.toggle([row.key]);
    else this.editor.select([row.key]);
    this.last = row.key;
    this.draw();
  }

  private onKey(event: KeyboardEvent): void {
    const from = this.rows.findIndex(({ key }) => key === this.last);
    const goal = { ArrowDown: from + 1, ArrowUp: from < 0 ? this.rows.length - 1 : from - 1, Home: 0, End: this.rows.length - 1 }[event.key];
    if (goal === undefined || event.altKey) return;
    // In here the arrows go through the list and do not move what is selected.
    event.preventDefault();
    event.stopPropagation();
    const index = Math.max(0, Math.min(this.rows.length - 1, goal));
    this.scrollTo(index);
    this.pick(index, event);
  }

  private scrollTo(index: number): void {
    const { scrollTop, clientHeight } = this.scroller;
    const top = index * ROW_HEIGHT;
    if (top < scrollTop) this.scroller.scrollTop = top;
    else if (top + ROW_HEIGHT > scrollTop + clientHeight) this.scroller.scrollTop = top + ROW_HEIGHT - clientHeight;
  }
}
