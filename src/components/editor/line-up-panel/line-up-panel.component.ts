import type { Thing } from '../../../lib/editor/editor.types';
import { lineUp, spreadOut } from '../../../lib/editor/line-up';
import type { MapEditor } from '../../../lib/editor/map-editor';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { button, el } from '../../../utils/dom';
import { LEAST_SPREAD, LINE_UP_ROWS, LINE_UP_TEXT } from './line-up-panel.config';

export interface LineUpPanelOptions {
  readonly editor: MapEditor;
  readonly say: (message: string) => void;
  readonly onNote: (note: string | null) => void;
}

/** Buttons that line up several things, or spread them evenly. */
export class LineUpPanel {
  readonly root: HTMLElement;
  private readonly options: LineUpPanelOptions;
  private readonly spreads: readonly HTMLButtonElement[];

  constructor(options: LineUpPanelOptions) {
    this.options = options;
    const rows = LINE_UP_ROWS.map(({ axis, name, sides }) => {
      const spread = this.button(LINE_UP_TEXT.spread, name, LINE_UP_TEXT.spreadNote, () => this.change(LINE_UP_TEXT.spreadStep, (map, things) => spreadOut(map, things, axis)));
      const nodes = sides.map(([side, label]) =>
        this.button(label, name, side === 'middle' ? LINE_UP_TEXT.middleNote : LINE_UP_TEXT.note(label), () => this.change(LINE_UP_TEXT.step, (map, things) => lineUp(map, things, axis, side))));
      return { spread, row: el('div', 'ed-line-up', el('span', 'ed-label', name), ...nodes, spread) };
    });
    this.spreads = rows.map(({ spread }) => spread);
    this.root = el('section', 'ed-panel', el('h2', '', LINE_UP_TEXT.title), ...rows.map(({ row }) => row));
    this.root.ariaLabel = LINE_UP_TEXT.title;
  }

  show(): void {
    const count = this.options.editor.movable().length;
    this.root.hidden = count < 2;
    for (const node of this.spreads) node.disabled = count < LEAST_SPREAD;
  }

  private button(text: string, axis: string, note: string, onClick: () => void): HTMLButtonElement {
    const { onNote } = this.options;
    const node = button('ed-button', text, onClick);
    node.ariaLabel = LINE_UP_TEXT.named(axis, text);
    for (const event of ['pointerenter', 'focus'] as const) node.addEventListener(event, () => onNote(note));
    for (const event of ['pointerleave', 'blur'] as const) node.addEventListener(event, () => onNote(null));
    return node;
  }

  private change(label: string, edit: (map: MapFile, things: readonly Thing[]) => MapFile): void {
    const { editor, say } = this.options;
    const things = editor.movable();
    const result = editor.change(label, (map) => ({ map: edit(map, things) }));
    if (!result.ok) say(result.message);
  }
}
