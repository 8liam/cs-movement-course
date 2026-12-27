import { SENSITIVITY_RANGE } from '../../lib/input/view-angles.config';
import type { MovementSettings } from '../../lib/room/room.types';
import type { PersonalSettings } from '../../lib/storage/storage';
import { FOV_RANGE, TICK_RATES } from '../../lib/storage/storage.config';
import { el } from '../../utils/dom';
import { AIR_ACCELERATE_RANGE, GHOST, PRESETS, PRESTRAFES, RESTART_NOTE, SCORE_NOTE, TOGGLES } from './settings-panel.config';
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
    a.stamina === b.stamina
  );
}

function slider(label: string, range: Range, onChange: (value: number) => void): Slider {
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
  return { row: el('label', 'row', el('span', '', label), input, value), show };
}

function segment(label: string, onClick: () => void): HTMLButtonElement {
  const button = el('button', 'segment', label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

/** Live settings. Movement can follow the rooms or stay fixed everywhere; the rest is personal. */
export class SettingsPanel {
  readonly root: HTMLElement;
  private readonly handlers: SettingsPanelHandlers;
  private movement: MovementSettings;
  private personal: PersonalSettings;
  private readonly airAccelerate = slider('Air accelerate', AIR_ACCELERATE_RANGE, (value) =>
    this.changeMovement({ ...this.movement, airAccelerate: value }),
  );
  private readonly sensitivity = slider('Sensitivity', SENSITIVITY_RANGE, (value) =>
    this.changePersonal({ ...this.personal, sensitivity: value }),
  );
  private readonly fov = slider('Field of view', FOV_RANGE, (value) =>
    this.changePersonal({ ...this.personal, fov: value }),
  );
  private readonly ghost = el('input');
  private readonly presets = PRESETS.map(({ label, movement }) => ({
    movement,
    button: segment(label, () => this.handlers.onMovement(movement)),
  }));
  private readonly custom = el('span', 'segment custom', 'Custom');
  private readonly tickRates = TICK_RATES.map((rate) => ({
    rate,
    button: segment(`${rate}`, () => this.changePersonal({ ...this.personal, tickRate: rate })),
  }));
  private readonly prestrafes = PRESTRAFES.map(({ label, prestrafe }) => ({
    prestrafe,
    button: segment(label, () => this.changeMovement({ ...this.movement, prestrafe })),
  }));
  private readonly toggles = TOGGLES.map(({ key, label, note }) => {
    const input = el('input');
    input.type = 'checkbox';
    input.addEventListener('change', () =>
      this.changeMovement({ ...this.movement, [key]: input.checked }),
    );
    const row = el('label', 'row toggle', el('span', '', label), el('small', '', note), input);
    return { key, input, row };
  });

  constructor(
    movement: MovementSettings,
    personal: PersonalSettings,
    handlers: SettingsPanelHandlers,
  ) {
    this.movement = movement;
    this.personal = personal;
    this.handlers = handlers;
    this.ghost.type = 'checkbox';
    this.ghost.addEventListener('change', () => this.changePersonal({ ...this.personal, ghost: this.ghost.checked }));
    this.root = el(
      'section',
      'settings',
      el('h2', '', 'Movement'),
      el('div', 'segments', ...this.presets.map(({ button }) => button), this.custom),
      this.airAccelerate.row,
      el(
        'div',
        'row',
        el('span', '', 'Prestrafe'),
        el('div', 'segments', ...this.prestrafes.map(({ button }) => button)),
      ),
      ...this.toggles.map(({ row }) => row),
      el('p', 'note', SCORE_NOTE),
      el('h2', '', 'You'),
      this.sensitivity.row,
      this.fov.row,
      el(
        'div',
        'row',
        el('span', '', 'Tick rate'),
        el('div', 'segments', ...this.tickRates.map(({ button }) => button)),
      ),
      el('label', 'row toggle', el('span', '', GHOST.label), el('small', '', GHOST.note), this.ghost),
      el('p', 'note', RESTART_NOTE),
    );
    this.showMovement(null, movement);
    this.showPersonal(personal);
  }

  /** `override` is what the player fixed for all rooms, `active` is what the player moves with now. */
  showMovement(override: MovementSettings | null, active: MovementSettings): void {
    this.movement = active;
    this.airAccelerate.show(active.airAccelerate);
    for (const { key, input } of this.toggles) input.checked = active[key];
    for (const { prestrafe, button } of this.prestrafes) {
      button.classList.toggle('on', prestrafe === active.prestrafe);
      button.ariaPressed = `${prestrafe === active.prestrafe}`;
    }
    let known = false;
    for (const { movement, button } of this.presets) {
      const isOn = sameMovement(movement, override);
      known ||= isOn;
      button.classList.toggle('on', isOn);
      button.ariaPressed = `${isOn}`;
    }
    this.custom.classList.toggle('on', !known);
  }

  private showPersonal(personal: PersonalSettings): void {
    this.personal = personal;
    this.sensitivity.show(personal.sensitivity);
    this.fov.show(personal.fov);
    this.ghost.checked = personal.ghost;
    for (const { rate, button } of this.tickRates) {
      button.classList.toggle('on', rate === personal.tickRate);
      button.ariaPressed = `${rate === personal.tickRate}`;
    }
  }

  private changeMovement(movement: MovementSettings): void {
    this.handlers.onMovement(movement);
  }

  private changePersonal(personal: PersonalSettings): void {
    this.showPersonal(personal);
    this.handlers.onPersonal(personal);
  }
}
