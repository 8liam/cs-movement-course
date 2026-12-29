import { KZT_MOVEMENT, KZ_MOVEMENT, SKZ_MOVEMENT, STOCK_MOVEMENT } from '../../lib/room/room.config';
import type { MovementSettings, Prestrafe } from '../../lib/room/room.types';

export const AIR_ACCELERATE_RANGE = { min: 1, max: 200, step: 1 } as const;

/** null means: whatever the map picks. */
export const PRESETS: readonly { label: string; movement: MovementSettings | null }[] = [
  { label: 'Map', movement: null },
  { label: 'Vanilla', movement: STOCK_MOVEMENT },
  { label: 'KZ', movement: KZ_MOVEMENT },
  { label: 'KZTimer', movement: KZT_MOVEMENT },
  { label: 'SimpleKZ', movement: SKZ_MOVEMENT },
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

export const SCORE_NOTE = 'Best scores only count with the settings of the map. A reload goes back to them.';

export const GHOST = { label: 'Ghost', note: 'Your best run beside you' } as const;
export const TRAINER = { label: 'Strafe trainer', note: 'How good each jump was. G switches it' } as const;
export const RESTART_NOTE = 'A run has one sensitivity and movement. Changing them starts it over.';
