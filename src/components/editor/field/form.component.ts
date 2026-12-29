import type { Field } from '../../../lib/editor/fields.types';
import { el } from '../../../utils/dom';
import { FieldRow } from './field.component';
import type { FieldHandlers, ReadValue } from './field.types';

/** The letters over the columns. Every field says its own as well, for those who do not see them. */
function axesOf(names: readonly string[]): HTMLElement {
  const letters = names.map((name) => {
    const letter = el('span', '', name);
    letter.dataset['axis'] = name;
    return letter;
  });
  const node = el('div', 'ed-axes', el('div', '', ...letters));
  node.ariaHidden = 'true';
  return node;
}

function namesOf(field: Field | undefined): string {
  return field?.type === 'numbers' ? field.names.join() : '';
}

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
      this.root.replaceChildren(...this.rows.flatMap(({ root }, index) => {
        const field = fields[index];
        // Once over all rows that have the same.
        return field?.type === 'numbers' && namesOf(field) !== namesOf(fields[index - 1]) ? [axesOf(field.names), root] : [root];
      }));
    }
    for (const row of this.rows) row.show(read);
  }
}
