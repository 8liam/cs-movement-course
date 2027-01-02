import { changeSettings } from '../../../lib/editor/commands';
import type { FieldValue } from '../../../lib/editor/fields.types';
import type { MapEditor } from '../../../lib/editor/map-editor';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { isRecord } from '../../../lib/map-file/subject';
import { mapTickRate, movementOf, usualTickRate } from '../../../lib/map-file/lay-map';
import { el } from '../../../utils/dom';
import { Form } from '../field/form.component';
import { FIRST_PRESPEED, FIRST_STAGE_FIELD, MAP_FIELDS, MOVEMENT_FIELDS, NONE, OWN, PRESET, PRESPEED, PRESPEED_CHOICE, RULE_FIELDS, SETTINGS_TEXT, TICK_RATE } from './map-settings.config';

const MOVEMENT = 'movement.';

/** Choices are texts, and a file has true and false. */
function fromChoice(value: FieldValue): FieldValue {
  return value === 'true' ? true : value === 'false' ? false : value;
}

function valueOf(map: MapFile, path: string): FieldValue {
  const { movement, prespeed } = map;
  if (path === 'movement') return typeof movement === 'string' ? movement : OWN;
  if (path === PRESPEED_CHOICE.path) return prespeed === undefined ? PRESET : prespeed === null ? NONE : OWN;
  if (path === TICK_RATE.path) return `${mapTickRate(map)}`;
  const found: unknown = path.startsWith(MOVEMENT)
    ? Reflect.get(isRecord(movement) ? movement : {}, path.slice(MOVEMENT.length))
    : Reflect.get(map, path);
  if (typeof found === 'boolean') return String(found);
  return typeof found === 'string' || typeof found === 'number' ? found : undefined;
}

/** What changes in the file when a field gets this value. */
function changeFor(map: MapFile, path: string, value: FieldValue): Readonly<Record<string, unknown>> {
  if (path === 'movement' && value === OWN) {
    const movement = movementOf(map);
    // The rate stays, also where it came with the preset.
    const tickRate = mapTickRate(map);
    return { movement, tickRate: tickRate === usualTickRate({ movement }) ? undefined : tickRate };
  }
  if (path === PRESPEED_CHOICE.path) return { prespeed: value === PRESET ? undefined : value === NONE ? null : FIRST_PRESPEED };
  // Only written when it is not what the movement comes with.
  if (path === TICK_RATE.path) return { tickRate: value === `${usualTickRate(map)}` ? undefined : Number(value) };
  if (!path.startsWith(MOVEMENT)) return { [path]: fromChoice(value) };
  const key = path.slice(MOVEMENT.length);
  const { [key]: _, ...others }: Record<string, unknown> = isRecord(map.movement) ? map.movement : {};
  return { movement: value === undefined ? others : { ...others, [key]: fromChoice(value) } };
}

/** What the map says about itself. Shown while nothing is selected. */
export class MapSettings {
  readonly root: HTMLElement;
  private readonly editor: MapEditor;
  private readonly form: Form;

  constructor(editor: MapEditor, onNote: (note: string | null) => void) {
    this.editor = editor;
    this.form = new Form({ onChange: (path, value) => this.change(path, value), stepOf: () => editor.grid, onNote });
    this.root = el('section', 'ed-panel ed-inspector', el('h2', '', SETTINGS_TEXT.title), el('p', 'ed-note', SETTINGS_TEXT.hint), this.form.root);
    this.root.setAttribute('aria-label', SETTINGS_TEXT.label);
  }

  show(): void {
    const { map, selection } = this.editor;
    this.root.hidden = selection.size > 0;
    if (selection.size > 0) return;
    const fields = [
      ...MAP_FIELDS,
      ...(typeof map.movement === 'string' ? [] : MOVEMENT_FIELDS),
      PRESPEED_CHOICE,
      ...(typeof map.prespeed === 'number' ? [PRESPEED] : []),
      TICK_RATE,
      ...RULE_FIELDS,
      ...(map.zones.some(({ type }) => type === 'stage') || map.fallsBelow !== undefined ? [FIRST_STAGE_FIELD] : []),
    ];
    this.form.show(fields, (path) => valueOf(map, path));
  }

  private change(path: string, value: FieldValue): string | null {
    const result = this.editor.change('Map settings', (map) => changeSettings(map, changeFor(map, path, value)));
    return result.ok ? null : result.message;
  }
}
