import { KZT_MOVEMENT, KZ_MOVEMENT, STOCK_MOVEMENT } from '../../lib/room/room.config';
import type { MovementSettings, Prestrafe } from '../../lib/room/room.types';

export const AIR_ACCELERATE_RANGE = { min: 1, max: 200, step: 1 } as const;

/** null means: whatever the room picks. */
export const PRESETS: readonly { label: string; movement: MovementSettings | null }[] = [
  { label: 'Per room', movement: null },
  { label: 'Stock CS:GO', movement: STOCK_MOVEMENT },
  { label: 'KZ', movement: KZ_MOVEMENT },
  { label: 'KZTimer', movement: KZT_MOVEMENT },
];

export const TOGGLES = [
  { key: 'autobhop', label: 'Auto bhop', note: 'Hold jump to keep hopping' },
  { key: 'bhopSpeedClamp', label: 'Takeoff clamp', note: 'Cuts takeoff speed to 286 u/s' },
  { key: 'stamina', label: 'Stamina', note: 'Jumps tire you, as on stock servers' },
] as const satisfies readonly { key: keyof MovementSettings; label: string; note: string }[];

/** Top speed on the ground with W, a strafe key and a turn. */
export const PRESTRAFES: readonly { label: string; prestrafe: Prestrafe }[] = [
  { label: 'Off', prestrafe: 'off' },
  { label: '256', prestrafe: 'free' },
  { label: '276, KZTimer', prestrafe: 'kzt' },
];

export const SCORE_NOTE = 'Best scores only count with per-room settings. A reload goes back to them.';

export const GHOST = { label: 'Ghost', note: 'Your best run beside you' } as const;
export const RESTART_NOTE = 'A run has one sensitivity, tick rate and movement. Changing them starts it over.';
