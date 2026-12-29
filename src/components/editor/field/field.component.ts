import { plus } from '../../../lib/editor/exact';
import { readNumber } from '../../../lib/editor/fields';
import type { ChoiceField, Field, FieldValue, FlagField, NumberField, TextField } from '../../../lib/editor/fields.types';
import { el } from '../../../utils/dom';
import { DIGITS, FIELD_TEXT, LARGE_STEP, MIXED } from './field.config';
import type { FieldHandlers, ReadValue } from './field.types';
import { shortNumber } from './short-number';

type TextBox = HTMLInputElement | HTMLTextAreaElement;

/** One control and how it shows a value. */
interface Control {
  readonly node: HTMLElement;
  readonly show: (value: FieldValue | null) => void;
}

let count = 0;

function nextId(): string {
  return `editor-field-${++count}`;
}

/** What is typed and not taken yet stays when the map changes. `defaultValue` is what was shown last. */
function isDirty(input: TextBox): boolean {
  return input.value !== input.defaultValue;
}

function write(input: TextBox, text: string): void {
  input.defaultValue = text;
  input.value = text;
}

/** One line of a form: a label, one to three controls, and what is wrong with what was typed. */
export class FieldRow {
  readonly root: HTMLElement;
  private readonly handlers: FieldHandlers;
  private readonly controls: readonly (readonly [path: string, Control])[];
  private readonly problem = el('p', 'ed-problem');

  constructor(field: Field, handlers: FieldHandlers) {
    this.handlers = handlers;
    this.problem.id = nextId();
    this.problem.role = 'alert';
    this.problem.hidden = true;
    const id = nextId();
    this.controls = this.build(field, id);
    const label = field.type === 'numbers' ? el('span', 'ed-label', field.label) : el('label', 'ed-label', field.label);
    if (label instanceof HTMLLabelElement) label.htmlFor = id;
    const unit = field.type === 'number' && field.unit !== undefined ? [el('span', 'ed-unit', field.unit)] : [];
    this.root = el('div', `ed-field ed-field-${field.type}`, label, el('div', 'ed-controls', ...this.controls.map(([, { node }]) => node), ...unit), this.problem);
    // The groups of a form begin at some of them.
    this.root.dataset['path'] = field.path;
    const { note = null } = field;
    for (const event of ['pointerenter', 'focusin'] as const) this.root.addEventListener(event, () => handlers.onNote(note));
    for (const event of ['pointerleave', 'focusout'] as const) this.root.addEventListener(event, () => handlers.onNote(null));
  }

  show(read: ReadValue): void {
    for (const [path, control] of this.controls) control.show(read(path));
  }

  private build(field: Field, id: string): readonly (readonly [string, Control])[] {
    switch (field.type) {
      case 'number':
        return [[field.path, this.number(field.path, id, DIGITS.alone, field)]];
      case 'numbers':
        return field.names.map((name, index) => {
          const path = `${field.path}.${index}`;
          const control = this.number(path, nextId(), DIGITS.beside, {});
          control.node.setAttribute('aria-label', FIELD_TEXT.part(field.label, name));
          control.node.dataset['axis'] = name;
          return [path, control];
        });
      case 'choice':
        return [[field.path, this.choice(field, id)]];
      case 'flag':
        return [[field.path, this.flag(field, id)]];
      default:
        return [[field.path, this.text(field, id)]];
    }
  }

  private send(path: string, value: FieldValue, input: HTMLElement): boolean {
    return this.say(this.handlers.onChange(path, value), input);
  }

  private say(message: string | null, input: HTMLElement): boolean {
    this.problem.textContent = message;
    this.problem.hidden = message === null;
    if (message === null) {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    } else {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', this.problem.id);
    }
    return message === null;
  }

  /** Shows a number that fits, and all of it while the keyboard is in the field. `digits` is how many fit. */
  private number(path: string, id: string, digits: number, { step, fallback }: Pick<NumberField, 'step' | 'fallback'>): Control {
    const input = el('input', 'ed-input ed-number');
    input.id = id;
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.spellcheck = false;
    let shown: FieldValue | null = undefined;
    let isIn = false;
    const print = (): void => {
      const exact = typeof shown === 'number' ? String(shown) : '';
      const short = typeof shown === 'number' ? shortNumber(shown, digits) : '';
      write(input, isIn ? exact : short);
      input.title = exact === short ? '' : exact;
      input.classList.toggle('is-long', exact !== short);
    };
    // Before `takeText`, which selects what is there.
    input.addEventListener('focus', () => {
      isIn = true;
      if (!isDirty(input)) print();
    });
    const take = (value: FieldValue): void => {
      const text = input.value;
      const isTaken = this.send(path, value, input);
      // What can not be is still there to be put right.
      input.value = isTaken ? input.defaultValue : text;
    };
    this.takeText(input, () => {
      if (input.value.trim() === '' && fallback !== undefined) {
        take(undefined);
        return;
      }
      const value = readNumber(input.value);
      if (value === null) this.say(FIELD_TEXT.notNumber, input);
      else take(value);
    });
    // After `takeText`, which takes what was typed. When nobody typed, nothing but the text changes.
    input.addEventListener('blur', () => {
      isIn = false;
      if (!isDirty(input)) print();
    });
    input.addEventListener('keydown', (event) => {
      const way = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
      const from = isDirty(input) ? readNumber(input.value) : shown;
      if (way === 0 || typeof from !== 'number') return;
      event.preventDefault();
      take(plus(from, way * (step ?? this.handlers.stepOf()) * (event.shiftKey ? LARGE_STEP : 1)));
      input.select();
    });
    return {
      node: input,
      show: (value) => {
        input.placeholder = value === null ? FIELD_TEXT.mixed : (fallback ?? '');
        if (value === shown && isDirty(input)) return;
        shown = value;
        print();
        this.say(null, input);
      },
    };
  }

  private text({ path, isLong = false, isOptional = false, fallback = '' }: TextField, id: string): Control {
    const input = isLong ? el('textarea', 'ed-input ed-long') : el('input', 'ed-input');
    input.id = id;
    input.autocomplete = 'off';
    input.spellcheck = false;
    let shown: FieldValue | null = undefined;
    this.takeText(input, () => {
      const text = input.value;
      if (!this.send(path, isOptional && text.trim() === '' ? undefined : text, input)) input.value = text;
    });
    return {
      node: input,
      show: (value) => {
        input.placeholder = value === null ? FIELD_TEXT.mixed : fallback;
        if (value === shown && isDirty(input)) return;
        shown = value;
        write(input, typeof value === 'string' ? value : '');
        this.say(null, input);
      },
    };
  }

  /** Enter and leaving the field take what is there, Esc puts back what was. */
  private takeText(input: TextBox, take: () => void): void {
    const finish = (): void => {
      if (isDirty(input)) take();
    };
    input.addEventListener('blur', finish);
    input.addEventListener('focus', () => input.select());
    // The type of a listener does not know which of the two boxes it is.
    const onKey = (event: Event): void => {
      if (!(event instanceof KeyboardEvent)) return;
      if (event.key === 'Enter' && !(input instanceof HTMLTextAreaElement && event.shiftKey)) {
        event.preventDefault();
        finish();
        input.select();
      } else if (event.key === 'Escape') {
        event.stopPropagation();
        input.value = input.defaultValue;
        this.say(null, input);
        input.blur();
      }
    };
    input.addEventListener('keydown', onKey);
  }

  private choice({ path, options, fallback }: ChoiceField, id: string): Control {
    const select = el('select', 'ed-input');
    select.id = id;
    select.append(...options.map(({ value, label }) => new Option(label, value)));
    const mixed = new Option(FIELD_TEXT.mixedChoice, MIXED);
    mixed.disabled = true;
    select.addEventListener('change', () => this.send(path, select.value === fallback ? undefined : select.value, select));
    return {
      node: select,
      show: (value) => {
        if (value === null) select.append(mixed);
        else mixed.remove();
        select.value = value === null ? MIXED : String(value ?? fallback ?? '');
        this.say(null, select);
      },
    };
  }

  private flag({ path, fallback }: FlagField, id: string): Control {
    const box = el('input', 'ed-check');
    box.type = 'checkbox';
    box.id = id;
    box.addEventListener('change', () => this.send(path, box.checked === fallback ? undefined : box.checked, box));
    return {
      node: box,
      show: (value) => {
        box.indeterminate = value === null;
        box.checked = value === null ? false : value === true || (value === undefined && fallback);
      },
    };
  }
}
