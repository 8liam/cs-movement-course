import type { ChoiceField, Field } from '../../../lib/editor/fields.types';
import type { MapFile, Preset } from '../../../lib/map-file/map-file.types';
import { DEFAULT_TICK_RATE, TICK_RATES } from '../../../lib/room/room.config';

/** Choices that the file writes as a key that is there or not, or as null. */
export const OWN = 'own';
export const PRESET = 'preset';
export const NONE = 'none';

export const MODE_NAMES = { bhop: 'Bhop', surf: 'Surf', kz: 'KZ' } as const satisfies Record<MapFile['mode'], string>;

const PRESET_NAMES = {
  bhop: 'Bhop server',
  surf: 'Surf server',
  kz: 'KZ',
  kzt: 'KZTimer',
  skz: 'SimpleKZ',
  vnl: 'Vanilla KZ',
  stock: 'Stock CS:GO',
} as const satisfies Record<Preset, string>;

export const SETTINGS_TEXT = {
  title: 'Map',
  hint: 'Click a part to see its numbers.',
  label: 'Map settings',
} as const;

const YES_NO = [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }] as const;

export const MAP_FIELDS: readonly Field[] = [
  { type: 'text', path: 'title', label: 'Title', note: 'What players see in the menu.' },
  { type: 'text', path: 'author', label: 'Made by', isOptional: true },
  {
    type: 'choice', path: 'mode', label: 'Mode', note: 'What the map is about. It puts the parts you need first and sorts the map in the hub.',
    options: Object.entries(MODE_NAMES).map(([value, label]) => ({ value, label })),
  },
  {
    type: 'choice', path: 'movement', label: 'Movement', note: 'How players move, as on servers of that kind.',
    options: [...Object.entries(PRESET_NAMES).map(([value, label]) => ({ value, label })), { value: OWN, label: 'Own numbers' }],
  },
];

/** A choice of texts, and the file has a number. */
export const TICK_RATE: ChoiceField = {
  type: 'choice', path: 'tickRate', label: 'Tick rate', fallback: `${DEFAULT_TICK_RATE}`,
  note: 'Ticks per second, for everybody who plays this map. Another rate makes it another version for the leaderboard.',
  options: TICK_RATES.map((rate) => ({ value: `${rate}`, label: `${rate}` })),
};

/** Shown when the movement is given in numbers. */
export const MOVEMENT_FIELDS: readonly Field[] = [
  { type: 'number', path: 'movement.airAccelerate', label: 'Air accelerate', step: 1, note: 'sv_airaccelerate. How quickly a turn in the air gains speed.' },
  { type: 'choice', path: 'movement.autobhop', label: 'Auto bhop', options: YES_NO, note: 'Holding jump hops on by itself.' },
  { type: 'choice', path: 'movement.bhopSpeedClamp', label: 'Takeoff limit', options: YES_NO, note: 'No hop leaves the ground faster than 286.' },
  {
    type: 'choice', path: 'movement.prestrafe', label: 'Prestrafe', note: 'What turning on the ground does to the speed.',
    options: [{ value: 'off', label: 'None' }, { value: 'free', label: 'As the engine' }, { value: 'kzt', label: 'As KZTimer' }, { value: 'skz', label: 'As SimpleKZ' }],
  },
  { type: 'choice', path: 'movement.stamina', label: 'Stamina', options: YES_NO, note: 'Landing slows a player down.' },
];

export const PRESPEED_CHOICE: ChoiceField = {
  type: 'choice', path: 'prespeedKind', label: 'Start speed', note: 'The most speed a player can take out of the start.',
  options: [{ value: PRESET, label: 'As the movement' }, { value: OWN, label: 'Own limit' }, { value: NONE, label: 'No limit' }],
};
export const PRESPEED: Field = { type: 'number', path: 'prespeed', label: 'Limit', unit: 'units per second', step: 10 };

export const RULE_FIELDS: readonly Field[] = [
  {
    type: 'choice', path: 'checkpoints', label: 'Checkpoints', fallback: PRESET, note: 'Players can set a checkpoint and go back to it, as in KZ.',
    options: [{ value: PRESET, label: 'As the movement' }, ...YES_NO],
  },
  { type: 'number', path: 'killY', label: 'Fall height', fallback: '256 under it all', note: 'Feet under this height go back. Empty: 256 under the lowest part.' },
];
/** Only of use where there is a second one. */
export const FIRST_STAGE_FIELD: Field = {
  type: 'number', path: 'fallsBelow', label: 'In stage 1', fallback: 'the same', note: 'The fall height until the second stage is reached.',
};
/** A limit to begin with. */
export const FIRST_PRESPEED = 290;
