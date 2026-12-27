import { changeSettings, replaceThing } from '../../../lib/editor/commands';
import { EDITOR_TEXT, THING_NAMES } from '../../../lib/editor/editor.config';
import type { EditResult, ThingKey } from '../../../lib/editor/editor.types';
import { firstMessage, writeField } from '../../../lib/editor/fields';
import type { FieldValue } from '../../../lib/editor/fields.types';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { moveStage, stagesOf } from '../../../lib/editor/stages';
import { spawnKey, thingsOf } from '../../../lib/editor/things';
import { button, el } from '../../../utils/dom';
import { FieldRow } from '../field/field.component';
import { ARROWS, FALL_FIELD, STAGE_LIST_TEXT } from './stage-list.config';

export interface StageListHandlers {
  readonly onNote: (note: string | null) => void;
  /** Without an id it is the first stage. */
  readonly onPlay: (stage: string | null) => void;
  readonly onDraw: () => void;
  readonly onLook: (key: ThingKey) => void;
}

/** One stage. `id` is null for the first, which begins at the spawn of the map. */
interface Row {
  readonly id: string | null;
  readonly number: number;
  readonly name: string;
  readonly fallsBelow: number | undefined;
}

function reasonOf(result: EditResult): string | null {
  return result.ok ? null : result.message;
}

/** The stages in the order they are played, with the height under which a fall goes back. */
export class StageList {
  readonly root: HTMLElement;
  private readonly editor: MapEditor;
  private readonly handlers: StageListHandlers;
  private readonly rows = el('ol', 'ed-stages');
  private readonly none = el('p', 'ed-note', STAGE_LIST_TEXT.none);
  private fields: readonly FieldRow[] = [];
  private shown = '';

  constructor(editor: MapEditor, handlers: StageListHandlers) {
    this.editor = editor;
    this.handlers = handlers;
    this.root = el('section', 'ed-panel', el('h2', '', STAGE_LIST_TEXT.title), this.none, this.rows, el('div', 'ed-actions', button('ed-button', STAGE_LIST_TEXT.draw, handlers.onDraw)));
    this.root.setAttribute('aria-label', STAGE_LIST_TEXT.title);
    this.show();
  }

  show(): void {
    const { map, isDragging, selection } = this.editor;
    if (isDragging) return;
    const stages = stagesOf(map);
    const list: readonly Row[] = stages.length === 0 ? [] : [
      { id: null, number: 1, name: THING_NAMES.stage(1, undefined), fallsBelow: map.fallsBelow },
      ...stages.map(({ number, zone }) => ({ id: zone.id, number, name: THING_NAMES.stage(number, zone.name), fallsBelow: zone.fallsBelow })),
    ];
    this.none.hidden = list.length > 0;
    const wanted = JSON.stringify(list.map(({ id, name }) => [id, name]));
    // Only built again when it is another list, so that a field keeps what is being typed.
    if (wanted !== this.shown) {
      this.shown = wanted;
      const { activeElement } = document;
      const kept = activeElement instanceof HTMLElement && this.rows.contains(activeElement) ? activeElement.dataset['keep'] : undefined;
      this.fields = list.map((row) => this.fieldOf(row));
      this.rows.replaceChildren(...list.map((row, index) => this.row(row, list.length, this.fields[index])));
      // A stage that was moved with the keyboard can be moved on.
      if (kept !== undefined) [...this.rows.querySelectorAll<HTMLElement>('[data-keep]')].find(({ dataset }) => dataset['keep'] === kept)?.focus();
    }
    for (const [index, node] of [...this.rows.children].entries()) {
      const { id = null, fallsBelow } = list[index] ?? {};
      this.fields[index]?.show(() => fallsBelow);
      const isOn = id === null ? selection.has(spawnKey()) : selection.has(id) || selection.has(spawnKey(id));
      node.classList.toggle('on', isOn);
    }
  }

  private row({ id, number, name }: Row, count: number, field: FieldRow | undefined): HTMLElement {
    const { onPlay, onLook } = this.handlers;
    const look = button('ed-stage', '', () => onLook(id ?? spawnKey()));
    look.append(el('span', 'ed-name', name));
    const arrow = (way: 'earlier' | 'later', by: number, isEnd: boolean): readonly HTMLElement[] => {
      if (id === null) return [];
      const node = button('ed-button', ARROWS[way], () => {
        this.editor.change(STAGE_LIST_TEXT.order, (map) => ({ map: moveStage(map, id, by) }));
      });
      node.title = STAGE_LIST_TEXT[way];
      node.ariaLabel = way === 'earlier' ? STAGE_LIST_TEXT.earlierOf(number) : STAGE_LIST_TEXT.laterOf(number);
      node.dataset['keep'] = `${way} ${id}`;
      node.disabled = isEnd;
      return [node];
    };
    const play = button('ed-button', STAGE_LIST_TEXT.play, () => onPlay(id));
    play.ariaLabel = STAGE_LIST_TEXT.playOf(number);
    return el('li', '', el('div', 'ed-stage-line', look, ...arrow('earlier', -1, number === 2), ...arrow('later', 1, number === count), play), ...(field === undefined ? [] : [field.root]));
  }

  private fieldOf({ id, number }: Row): FieldRow {
    return new FieldRow(FALL_FIELD, {
      onChange: (_, value) => this.changeFall(id, number, value),
      stepOf: () => this.editor.grid,
      onNote: this.handlers.onNote,
    });
  }

  private changeFall(id: string | null, number: number, value: FieldValue): string | null {
    const { editor } = this;
    const label = STAGE_LIST_TEXT.fall(number);
    if (id === null) return reasonOf(editor.change(label, (map) => changeSettings(map, { fallsBelow: value })));
    if (editor.locked.has(id)) return EDITOR_TEXT.locked;
    const thing = thingsOf(editor.map).get(id);
    if (thing === undefined) return null;
    const reading = writeField(thing, FALL_FIELD.path, value);
    return reading.ok ? reasonOf(editor.change(label, (map) => ({ map: replaceThing(map, id, reading.value) }))) : firstMessage(reading.problems);
  }
}
