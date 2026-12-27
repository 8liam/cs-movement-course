import type { ScoreKind } from '../lib/room/room.types';

const LARGEST = 6000;
/** Ready-made strings: the speed readout changes nearly every frame. */
const WHOLE = Array.from({ length: LARGEST + 1 }, (_, i) => `${i}`);

export function whole(value: number): string {
  return WHOLE[Math.max(0, Math.min(LARGEST, Math.round(value)))] ?? '0';
}

/** Rounds up, so it never says that a run was faster than it was. Every time on the screen goes through here. */
export function seconds(value: number): string {
  return (Math.ceil(value * 100) / 100).toFixed(2);
}

/** Like 1:05. */
export function minutes(value: number): string {
  const spent = Math.max(0, Math.floor(value));
  return `${Math.floor(spent / 60)}:${String(spent % 60).padStart(2, '0')}`;
}

export function score(value: number, kind: ScoreKind): string {
  return kind === 'distance' ? `${value.toFixed(1)} u` : `${seconds(value)} s`;
}

export function count(value: number, name: string): string {
  return `${value} ${name}${value === 1 ? '' : 'S'}`;
}

export function signed(value: number): string {
  const rounded = Math.round(value);
  return rounded < 0 ? `${rounded}` : `+${rounded}`;
}
