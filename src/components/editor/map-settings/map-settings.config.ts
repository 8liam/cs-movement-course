import type { ChoiceField, Field } from '../../../lib/editor/fields.types';
import type { MapFile, Preset } from '../../../lib/map-file/map-file.types';
import { TICK_RATES } from '../../../lib/room/room.config';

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
  ksf: 'KSF (CS:S surf)',
} as const satisfies Record<Preset, string>;

export const SETTINGS_TEXT = {
  title: 'Map settings',
  hint: 'Select a part to change it here.',
  label: 'Map settings',
} as const;

const YES_NO = [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }] as const;

export const MAP_FIELDS: readonly Field[] = [
  { type: 'text', path: 'title', label: 'Title', note: 'What players see in the menu.' },
  { type: 'text', path: 'author', label: 'Author', isOptional: true, note: 'Your name, or whoever made the map. Players see it with the title.' },
  {
    type: 'choice', path: 'mode', label: 'Mode', note: 'What the map is about. It puts the parts you need first and sorts the map in the hub.',
    options: Object.entries(MODE_NAMES).map(([value, label]) => ({ value, label })),
  },
  {
    type: 'choice', path: 'movement', label: 'Movement', note: 'How players move, as on servers of that kind.',
    options: [...Object.entries(PRESET_NAMES).map(([value, label]) => ({ value, label })), { value: OWN, label: 'Custom' }],
  },
];

/** A choice of texts, and the file has a number. */
export const TICK_RATE: ChoiceField = {
  type: 'choice', path: 'tickRate', label: 'Tick rate',
  note: 'Ticks per second, for everybody who plays this map. Another rate makes it another version for the leaderboard. 66 is the usual one of CS:S.',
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
  {
    type: 'choice', path: 'movement.game', label: 'Player', fallback: 'csgo', note: 'A player of CS:S is 62 units tall and 45 ducked, not 72 and 54.',
    options: [{ value: 'csgo', label: 'CS:GO' }, { value: 'css', label: 'CS:S' }],
  },
];

export const PRESPEED_CHOICE: ChoiceField = {
  type: 'choice', path: 'prespeedKind', label: 'Start speed', note: 'The most speed a player can take out of the start.',
  options: [{ value: PRESET, label: 'Set by Movement' }, { value: OWN, label: 'Custom limit' }, { value: NONE, label: 'No limit' }],
};
export const PRESPEED: Field = { type: 'number', path: 'prespeed', label: 'Limit', unit: 'units per second', step: 10 };

export const RULE_FIELDS: readonly Field[] = [
  {
    type: 'choice', path: 'checkpoints', label: 'Checkpoints', fallback: PRESET, note: 'Players can set a checkpoint and go back to it, as in KZ.',
    options: [{ value: PRESET, label: 'Set by Movement' }, ...YES_NO],
  },
  { type: 'number', path: 'killY', label: 'Fallen below', fallback: '256 under it all', note: 'A player whose feet get under this height goes back. Empty: 256 under the lowest part.' },
];
/** Only of use where there is a second one. */
export const FIRST_STAGE_FIELD: Field = {
  type: 'number', path: 'fallsBelow', label: 'In stage 1', fallback: 'the same', note: 'The same height, but only until the second stage is reached.',
};
/** A limit to begin with. */
export const FIRST_PRESPEED = 290;
