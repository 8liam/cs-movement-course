import { boundsOfAll } from '../../../lib/editor/bounds';
import { GRID_SIZES } from '../../../lib/editor/editor.config';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { AXIS_LETTERS } from '../../../lib/editor-view/view.config';
import { sizeText } from '../../../lib/editor-view/numbers';
import type { ViewStatus } from '../../../lib/editor-view/viewport';
import { LiveText, button, el } from '../../../utils/dom';
import { STATUS_TEXT } from './status-bar.config';

/** The grid, where the pointer is, how large the selection is, what can be done now, and help. */
export class StatusBar {
  readonly root: HTMLElement;
  /** Room for more before the help, like the warnings. */
  readonly more = el('div', 'ed-group');
  private readonly editor: MapEditor;
  private readonly grid = el('select', 'ed-input');
  private readonly place = new LiveText('ed-place');
  private readonly size = new LiveText('ed-size');
  private readonly hint = new LiveText('ed-hint');
  /** More about what the pointer rests on beats the hint of the tool. */
  private note: string | null = null;
  private toolHint = '';

  constructor(editor: MapEditor, onHelp: () => void) {
    this.editor = editor;
    this.grid.id = 'editor-grid';
    this.grid.append(...GRID_SIZES.map((size) => new Option(String(size), String(size))));
    this.grid.addEventListener('change', () => editor.setGrid(Number(this.grid.value)));
    const label = el('label', '', STATUS_TEXT.grid);
    label.htmlFor = this.grid.id;
    const step = (text: string, name: string, by: number): HTMLButtonElement => {
      const node = button('ed-button', text, () => editor.stepGrid(by));
      node.ariaLabel = name;
      return node;
    };
    this.root = el(
      'footer', 'ed-status',
      el('div', 'ed-grid', label, step('-', STATUS_TEXT.smaller, -1), this.grid, step('+', STATUS_TEXT.larger, 1)),
      this.place.node, this.size.node, this.hint.node, this.more, button('ed-button', STATUS_TEXT.help, onHelp),
    );
    this.root.ariaLabel = STATUS_TEXT.label;
  }

  showEditor(): void {
    const { editor } = this;
    this.grid.value = String(editor.grid);
    const box = boundsOfAll(editor.selected());
    this.size.set(box === null ? STATUS_TEXT.noSize : `${STATUS_TEXT.size} ${sizeText(box)}`);
  }

  showView({ at, hint, hovered }: ViewStatus): void {
    this.place.set(at === null ? STATUS_TEXT.nowhere : at.map((value, axis) => `${AXIS_LETTERS[axis] ?? ''} ${Math.round(value)}`).join('  '));
    this.toolHint = hovered === null ? hint : `${hovered}. ${hint}`;
    this.hint.set(this.note ?? this.toolHint);
  }

  showNote(note: string | null): void {
    this.note = note;
    this.hint.set(note ?? this.toolHint);
  }
}
