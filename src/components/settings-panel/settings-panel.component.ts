import { SENSITIVITY_RANGE } from '../../lib/input/view-angles.config';
import type { MovementSettings } from '../../lib/room/room.types';
import type { PersonalSettings } from '../../lib/storage/storage';
import { FOV_RANGE } from '../../lib/storage/storage.config';
import { button, el } from '../../utils/dom';
import { AIR_ACCELERATE_RANGE, GHOST, PRESETS, PRESTRAFES, SENSITIVITY_NOTE, SETTINGS_TEXT, TOGGLES, TRAINER } from './settings-panel.config';
import type { KeyGroup } from './settings-panel.config';
import type { SettingsPanelHandlers } from './settings-panel.types';

interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

interface Slider {
  readonly row: HTMLElement;
  show(value: number): void;
}

function sameMovement(a: MovementSettings | null, b: MovementSettings | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.airAccelerate === b.airAccelerate &&
    a.autobhop === b.autobhop &&
    a.bhopSpeedClamp === b.bhopSpeedClamp &&
    a.prestrafe === b.prestrafe &&
    a.stamina === b.stamina &&
    (a.game ?? 'csgo') === (b.game ?? 'csgo')
  );
}

function slider(label: string, range: Range, onChange: (value: number) => void, note?: string): Slider {
  const input = el('input');
  input.type = 'range';
  input.min = `${range.min}`;
  input.max = `${range.max}`;
  input.step = `${range.step}`;
  const value = el('output');
  const show = (shown: number): void => {
    input.value = `${shown}`;
    value.textContent = range.step < 1 ? shown.toFixed(2) : `${shown}`;
  };
  input.addEventListener('input', () => {
    show(input.valueAsNumber);
    onChange(input.valueAsNumber);
  });
  return { row: el('label', 'row', el('span', '', label), input, value, ...(note === undefined ? [] : [el('small', '', note)])), show };
}

function choices(label: string, buttons: readonly HTMLElement[], ...more: HTMLElement[]): HTMLElement {
  const group = el('div', 'segments', ...buttons);
  group.role = 'group';
  group.ariaLabel = label;
  return el('div', 'row', el('span', '', label), group, ...more);
}

function toggleRow({ label, note }: { readonly label: string; readonly note: string }, input: HTMLInputElement): HTMLElement {
  return el('label', 'row toggle', el('span', '', label), el('small', '', note), input);
}

function keyGroup({ name, keys }: KeyGroup): HTMLElement {
  return el(
    'section',
    '',
    el('h4', '', name),
    el('dl', '', ...keys.flatMap(([caps, does]) => [el('dt', '', ...caps.map((cap) => el('kbd', 'cap', cap))), el('dd', '', does)])),
  );
}

/** Live settings. Movement can follow the rooms or stay fixed everywhere; the rest is personal. */
export class SettingsPanel {
  readonly root: HTMLElement;
  private readonly handlers: SettingsPanelHandlers;
  private movement: MovementSettings;
  private personal: PersonalSettings;
  private readonly airAccelerate = slider(SETTINGS_TEXT.airAccelerate, AIR_ACCELERATE_RANGE, (value) =>
    this.changeMovement({ ...this.movement, airAccelerate: value }),
  );
  private readonly sensitivity = slider(SETTINGS_TEXT.sensitivity, SENSITIVITY_RANGE, (value) =>
    this.changePersonal({ ...this.personal, sensitivity: value }),
    SENSITIVITY_NOTE,
  );
  private readonly fov = slider(SETTINGS_TEXT.fov, FOV_RANGE, (value) =>
    this.changePersonal({ ...this.personal, fov: value }),
  );
  private readonly ghost = el('input');
  private readonly trainer = el('input');
  private readonly presets = PRESETS.map(({ label, movement }) => ({
    movement,
    button: button('segment', label, () => this.handlers.onMovement(movement)),
  }));
  private readonly custom = el('small', '', SETTINGS_TEXT.custom);
  private readonly prestrafes = PRESTRAFES.map(({ label, prestrafe }) => ({
    prestrafe,
    button: button('segment', label, () => this.changeMovement({ ...this.movement, prestrafe })),
  }));
  private readonly toggles = TOGGLES.map(({ key, label, note }) => {
    const input = el('input');
    input.type = 'checkbox';
    input.addEventListener('change', () =>
      this.changeMovement({ ...this.movement, [key]: input.checked }),
    );
    return { key, input, row: toggleRow({ label, note }, input) };
  });

  constructor(
    movement: MovementSettings,
    personal: PersonalSettings,
    keys: readonly KeyGroup[],
    handlers: SettingsPanelHandlers,
  ) {
    this.movement = movement;
    this.personal = personal;
    this.handlers = handlers;
    this.ghost.type = 'checkbox';
    this.ghost.addEventListener('change', () => this.changePersonal({ ...this.personal, ghost: this.ghost.checked }));
    this.trainer.type = 'checkbox';
    this.trainer.addEventListener('change', () => this.changePersonal({ ...this.personal, trainer: this.trainer.checked }));
    this.root = el(
      'div',
      'settings',
      el(
        'section',
        'settings-group',
        el('h3', '', SETTINGS_TEXT.you),
        this.sensitivity.row,
        this.fov.row,
        toggleRow(GHOST, this.ghost),
        toggleRow(TRAINER, this.trainer),
      ),
      el('section', 'settings-group', el('h3', '', SETTINGS_TEXT.keys), el('div', 'key-groups', ...keys.map(keyGroup))),
      el(
        'section',
        'settings-group',
        el('h3', '', SETTINGS_TEXT.movement),
        el('p', 'note', SETTINGS_TEXT.movementNote),
        choices(SETTINGS_TEXT.preset, this.presets.map(({ button: node }) => node), this.custom),
        this.airAccelerate.row,
        choices(SETTINGS_TEXT.prestrafe, this.prestrafes.map(({ button: node }) => node)),
        ...this.toggles.map(({ row }) => row),
      ),
    );
    this.showMovement(null, movement);
    this.showPersonal(personal);
  }

  /** `override` is what the player fixed for all rooms, `active` is what the player moves with now. */
  showMovement(override: MovementSettings | null, active: MovementSettings): void {
    this.movement = active;
    this.airAccelerate.show(active.airAccelerate);
    for (const { key, input } of this.toggles) input.checked = active[key];
    for (const { prestrafe, button: node } of this.prestrafes) node.ariaPressed = `${prestrafe === active.prestrafe}`;
    let known = false;
    for (const { movement, button: node } of this.presets) {
      const isOn = sameMovement(movement, override);
      known ||= isOn;
      node.ariaPressed = `${isOn}`;
    }
    this.custom.hidden = known;
  }

  showPersonal(personal: PersonalSettings): void {
    this.personal = personal;
    this.sensitivity.show(personal.sensitivity);
    this.fov.show(personal.fov);
    this.ghost.checked = personal.ghost;
    this.trainer.checked = personal.trainer;
  }

  private changeMovement(movement: MovementSettings): void {
    this.handlers.onMovement(movement);
  }

  private changePersonal(personal: PersonalSettings): void {
    this.showPersonal(personal);
    this.handlers.onPersonal(personal);
  }
}
