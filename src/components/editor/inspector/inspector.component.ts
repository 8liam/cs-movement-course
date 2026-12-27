import { replaceThing } from '../../../lib/editor/commands';
import type { Point } from '../../../lib/geometry/geometry.types';
import type { Thing, ThingKey } from '../../../lib/editor/editor.types';
import { EDITOR_TEXT } from '../../../lib/editor/editor.config';
import { fieldsOf, firstMessage, sharedValue, writeField } from '../../../lib/editor/fields';
import type { FieldValue } from '../../../lib/editor/fields.types';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { moveThing } from '../../../lib/editor/move-thing';
import { stageOf } from '../../../lib/editor/stages';
import { keyOf, nameOf, withThings } from '../../../lib/editor/things';
import { el } from '../../../utils/dom';
import { Form } from '../field/form.component';
import { FREE_SHAPE, INSPECTOR_ACTIONS, INSPECTOR_TEXT, MOVE_BY, PLAY_STAGE, STAGE_ACTIONS } from './inspector.config';

export interface InspectorHandlers {
  readonly onNote: (note: string | null) => void;
  /** A button for a command, by its id. */
  readonly buttonFor: (command: string, name: string) => HTMLElement;
}

/** The kind of what is selected, for the undo button. */
function labelFor(things: readonly Thing[]): string {
  const [first] = things;
  return things.length === 1 && first !== undefined ? `Numbers of ${nameOf(first)}` : `Numbers of ${things.length} things`;
}

/** Every number of what is selected, to be typed exactly. */
export class Inspector {
  readonly root: HTMLElement;
  private readonly editor: MapEditor;
  private readonly title = el('h2', '');
  private readonly hint = el('p', 'ed-note');
  private readonly form: Form;
  private readonly play: HTMLElement;
  private readonly order: HTMLElement;
  private readonly freeShape: HTMLElement;

  constructor(editor: MapEditor, { onNote, buttonFor }: InspectorHandlers) {
    this.editor = editor;
    this.form = new Form({ onChange: (path, value) => this.change(path, value), stepOf: () => editor.grid, onNote });
    this.play = el('div', 'ed-actions', buttonFor(PLAY_STAGE.command, PLAY_STAGE.name));
    this.order = el('div', 'ed-actions', ...STAGE_ACTIONS.map(({ command, name }) => buttonFor(command, name)));
    this.freeShape = el('div', 'ed-actions', buttonFor(FREE_SHAPE.command, FREE_SHAPE.name));
    this.root = el('section', 'ed-panel ed-inspector', this.title, this.hint, this.form.root, this.play, this.order, this.freeShape, el('div', 'ed-actions', ...INSPECTOR_ACTIONS.map(({ command, name }) => buttonFor(command, name))));
    this.root.setAttribute('aria-label', INSPECTOR_TEXT.title);
  }

  show(): void {
    const things = this.editor.selected();
    this.root.hidden = things.length === 0;
    const [first] = things;
    if (first === undefined) return;
    const isOne = things.length === 1;
    const fields = fieldsOf(things).filter(({ path }) => isOne || path !== 'id');
    this.title.textContent = isOne ? nameOf(first) : INSPECTOR_TEXT.several(things.length);
    this.hint.textContent = isOne ? null : fields.length === 0 ? INSPECTOR_TEXT.nothingShared : INSPECTOR_TEXT.shared;
    this.hint.hidden = isOne;
    this.play.hidden = stageOf(things) === null;
    this.order.hidden = !(isOne && first.kind === 'zone' && first.item.type === 'stage');
    this.freeShape.hidden = !things.every((thing) => thing.kind === 'part' && (thing.item.type === 'block' || thing.item.type === 'wedge'));
    this.form.show([...fields, MOVE_BY], (path) => (path.startsWith(`${MOVE_BY.path}.`) ? undefined : sharedValue(things, path)), [...this.editor.selection].join(' '));
  }

  private move(things: readonly Thing[], path: string, value: FieldValue): string | null {
    const axis = MOVE_BY.names.findIndex((_, index) => path === `${MOVE_BY.path}.${index}`);
    const by = typeof value === 'number' ? value : 0;
    const way: Point = [axis === 0 ? by : 0, axis === 1 ? by : 0, axis === 2 ? by : 0];
    const result = this.editor.change(MOVE_BY.label, (map) => ({ map: withThings(map, things.map((thing) => moveThing(thing, way))) }));
    return result.ok ? null : result.message;
  }

  private change(path: string, value: FieldValue): string | null {
    const { editor } = this;
    const things = editor.selected();
    if (editor.unlocked().size < things.length) return EDITOR_TEXT.locked;
    if (path.startsWith(`${MOVE_BY.path}.`)) return this.move(things, path, value);
    let trouble: string | null = null;
    const result = editor.change(labelFor(things), (start) => {
      let map = start;
      const selection: ThingKey[] = [];
      for (const thing of things) {
        const reading = writeField(thing, path, value);
        if (!reading.ok) {
          trouble = firstMessage(reading.problems);
          return { message: trouble };
        }
        map = replaceThing(map, keyOf(thing), reading.value);
        selection.push(keyOf(reading.value));
      }
      return { map, selection };
    });
    return result.ok ? null : (trouble ?? result.message);
  }
}
