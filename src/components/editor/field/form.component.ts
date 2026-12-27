import type { Field } from '../../../lib/editor/fields.types';
import { el } from '../../../utils/dom';
import { FieldRow } from './field.component';
import type { FieldHandlers, ReadValue } from './field.types';

/** Lines of controls. Only built again when they are other ones, so that a field keeps the keyboard. */
export class Form {
  readonly root = el('div', 'ed-form');
  private readonly handlers: FieldHandlers;
  private rows: readonly FieldRow[] = [];
  private shown = '';

  constructor(handlers: FieldHandlers) {
    this.handlers = handlers;
  }

  show(fields: readonly Field[], read: ReadValue, name = ''): void {
    const wanted = `${name} ${fields.map(({ path, label }) => `${path} ${label}`).join('|')}`;
    if (wanted !== this.shown) {
      this.shown = wanted;
      this.rows = fields.map((field) => new FieldRow(field, this.handlers));
      this.root.replaceChildren(...this.rows.map(({ root }) => root));
    }
    for (const row of this.rows) row.show(read);
  }
}
