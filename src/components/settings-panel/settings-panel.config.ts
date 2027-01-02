import { KSF_MOVEMENT, KZT_MOVEMENT, KZ_MOVEMENT, SKZ_MOVEMENT, STOCK_MOVEMENT } from '../../lib/room/room.config';
import type { MovementSettings, Prestrafe } from '../../lib/room/room.types';

export const AIR_ACCELERATE_RANGE = { min: 1, max: 200, step: 1 } as const;

/** null means: whatever the map picks. */
export const PRESETS: readonly { label: string; movement: MovementSettings | null }[] = [
  { label: 'Map', movement: null },
  { label: 'Vanilla', movement: STOCK_MOVEMENT },
  { label: 'KZ', movement: KZ_MOVEMENT },
  { label: 'KZTimer', movement: KZT_MOVEMENT },
  { label: 'SimpleKZ', movement: SKZ_MOVEMENT },
  { label: 'KSF', movement: KSF_MOVEMENT },
];

export const TOGGLES = [
  { key: 'autobhop', label: 'Auto bhop', note: 'Hold jump to keep hopping' },
  { key: 'bhopSpeedClamp', label: 'Takeoff clamp', note: 'Cuts takeoff speed to 286 u/s' },
  { key: 'stamina', label: 'Stamina', note: 'Jumps tire you, as on stock servers' },
] as const satisfies readonly { key: keyof MovementSettings; label: string; note: string }[];

/** What a turn adds on the ground. 256 is the top speed with W and a strafe key. KZTimer and SimpleKZ go up to 276. */
export const PRESTRAFES: readonly { label: string; prestrafe: Prestrafe }[] = [
  { label: 'Off', prestrafe: 'off' },
  { label: '256', prestrafe: 'free' },
  { label: 'KZTimer', prestrafe: 'kzt' },
  { label: 'SimpleKZ', prestrafe: 'skz' },
];

export const SETTINGS_TEXT = {
  you: 'Mouse and view',
  sensitivity: 'Sensitivity',
  fov: 'Field of view',
  movement: 'Movement',
  movementNote: 'A run only counts with the settings of the map. A change starts the run over, and a reload goes back to the map.',
  preset: 'Preset',
  custom: 'Changed by hand.',
  airAccelerate: 'Air accelerate',
  prestrafe: 'Prestrafe',
  keys: 'Keys',
} as const;

export const SENSITIVITY_NOTE = 'A change starts the run over';
export const GHOST = { label: 'Ghost', note: 'Your best run beside you' } as const;
export const TRAINER = { label: 'Strafe trainer', note: 'Your sync, and a tip after a bad jump. G switches it' } as const;

export interface KeyGroup {
  readonly name: string;
  readonly keys: readonly (readonly [caps: readonly string[], does: string])[];
}

/** All keys of the game, together with those they are used with. Without what this course does not have. */
export function keysFor(hasHub: boolean, hasCheckpoints: boolean): readonly KeyGroup[] {
  return [
    { name: 'Moving', keys: [[['W', 'A', 'S', 'D'], 'move'], [['Space', 'Wheel'], 'jump'], [['Ctrl', 'Cmd', 'C'], 'duck'], [['Shift'], 'walk']] },
    { name: 'Runs', keys: [[['R'], 'restart'], [['V'], 'watch your best run'], ...(hasHub ? [[['H'], 'back to the hub'] as const] : [])] },
    ...(hasCheckpoints ? [{ name: 'Checkpoints, in KZ maps', keys: [[['1'], 'set a checkpoint'], [['2'], 'go back to it']] } as const] : []),
    { name: 'Screen', keys: [[['G'], 'strafe trainer'], [['Esc'], 'menu']] },
  ];
}
