import { cornerChoice } from '../../../lib/editor/corner-choice';
import type { CornerChoice } from '../../../lib/editor/corner-choice';
import type { EditResult } from '../../../lib/editor/editor.types';
import { firstMessage, readField, writeField } from '../../../lib/editor/fields';
import { CORNER_NAMES } from '../../../lib/editor/fields.config';
import type { FieldValue } from '../../../lib/editor/fields.types';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { plainReason } from '../../../lib/editor/reason';
import { withThings } from '../../../lib/editor/things';
import { button, el } from '../../../utils/dom';
import { Form } from '../field/form.component';
import { CORNER_PANEL_TEXT } from './corner-panel.config';

export interface CornerPanelOptions {
  readonly editor: MapEditor;
  readonly say: (message: string) => void;
  readonly onNote: (note: string | null) => void;
  /** Is the tool for corners in the hand? */
  readonly isEditing: () => boolean;
  /** Takes it, or puts it back. */
  readonly onToggle: () => void;
  readonly onAdd: () => void;
}

/** The corner that is chosen, to be typed exactly, and what can be done with it. */
export class CornerPanel {
  readonly root: HTMLElement;
  private readonly options: CornerPanelOptions;
  private readonly choice: CornerChoice;
  private readonly hint = el('p', 'ed-note');
  private readonly form: Form;
  private readonly toggle: HTMLButtonElement;
  private readonly remove: HTMLButtonElement;

  constructor(options: CornerPanelOptions) {
    const { editor, onNote, onToggle, onAdd } = options;
    this.options = options;
    this.choice = cornerChoice(editor);
    this.form = new Form({ onChange: (path, value) => this.change(path, value), stepOf: () => editor.grid, onNote });
    this.toggle = button('ed-button', CORNER_PANEL_TEXT.start, () => {
      onToggle();
      this.show();
    });
    this.remove = button('ed-button', CORNER_PANEL_TEXT.remove, () => this.tell(this.choice.remove()));
    this.root = el('section', 'ed-panel', el('h2', '', CORNER_PANEL_TEXT.title), this.hint, this.form.root, el('div', 'ed-actions', this.toggle, button('ed-button', CORNER_PANEL_TEXT.add, onAdd), this.remove));
    this.root.ariaLabel = CORNER_PANEL_TEXT.title;
    this.choice.subscribe(() => this.show());
  }

  show(): void {
    const { part, corners, only, isFree } = this.choice;
    this.root.hidden = part === null;
    if (part === null) return;
    this.toggle.textContent = this.options.isEditing() ? CORNER_PANEL_TEXT.stop : CORNER_PANEL_TEXT.start;
    this.remove.disabled = corners.size === 0;
    const about = only !== null ? (part.yaw === undefined ? '' : CORNER_PANEL_TEXT.turned) : corners.size === 0 ? CORNER_PANEL_TEXT.none : CORNER_PANEL_TEXT.several(corners.size);
    this.hint.textContent = `${about} ${isFree ? '' : CORNER_PANEL_TEXT.becomes}`.trim();
    this.hint.hidden = this.hint.textContent === '';
    const fields = only === null ? [] : [{ type: 'numbers', path: `points.${only}`, label: `${CORNER_PANEL_TEXT.one(only + 1)} ${CORNER_PANEL_TEXT.place}`, names: CORNER_NAMES, note: CORNER_PANEL_TEXT.placeNote } as const];
    this.form.show(fields, (path) => readField({ kind: 'part', item: part }, path), part.id);
  }

  private change(path: string, value: FieldValue): string | null {
    const { part } = this.choice;
    if (part === null) return null;
    const reading = writeField({ kind: 'part', item: part }, path, value);
    if (!reading.ok) return plainReason(firstMessage(reading.problems), part);
    const result = this.options.editor.change(CORNER_PANEL_TEXT.one(Number(path.split('.')[1]) + 1), (map) => ({ map: withThings(map, [reading.value]) }));
    return result.ok ? null : plainReason(result.message, part);
  }

  private tell(result: EditResult): void {
    if (!result.ok) this.options.say(result.message);
  }
}
