import type { ScoreKind } from '../lib/room/room.types';

const LARGEST = 6000;
/** Ready-made strings: the speed readout changes nearly every frame. */
const WHOLE = Array.from({ length: LARGEST + 1 }, (_, i) => `${i}`);

export function whole(value: number): string {
  return WHOLE[Math.max(0, Math.min(LARGEST, Math.round(value)))] ?? '0';
}

export function seconds(value: number): string {
  return value.toFixed(2);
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
