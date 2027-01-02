import type { ScoreKind } from '../lib/room/room.types';

const LARGEST = 6000;
/** Ready-made strings: the speed readout changes nearly every frame. */
const WHOLE = Array.from({ length: LARGEST + 1 }, (_, i) => `${i}`);

export function whole(value: number): string {
  return WHOLE[Math.max(0, Math.min(LARGEST, Math.round(value)))] ?? '0';
}

/** Far less than a tick. A time can be this much off, as most of them have no exact number: 7 ticks at 100 come out as 0.07000000000000001. */
const LEAST = 1e-6;

/** In hundredths, rounded up. */
function hundredths(value: number): number {
  return Math.ceil(value * 100 - LEAST);
}

/** Rounds up, so it never says that a run was faster than it was. Every time on the screen goes through here. */
export function seconds(value: number): string {
  return (hundredths(value) / 100).toFixed(2);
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

/** Like "3 teleports", for a sentence. */
export function counted(value: number, name: string): string {
  return `${value} ${name}${value === 1 ? '' : 's'}`;
}

/** Like 1st, 2nd, 11th. */
export function ordinal(value: number): string {
  const isTeen = Math.floor(value / 10) % 10 === 1;
  return `${value}${(isTeen ? undefined : ['st', 'nd', 'rd'][(value % 10) - 1]) ?? 'th'}`;
}

/** How much less `time` is, by the numbers on the screen. In ticks where those are the same. */
export function gap(time: number, than: number, tickRate: number): string {
  const shown = hundredths(than) - hundredths(time);
  return shown > 0 ? `${(shown / 100).toFixed(2)} s` : counted(Math.round((than - time) * tickRate), 'tick');
}

/** How much later `time` is, by the numbers on the screen: `-0.32` is ahead. In ticks where those are the same. */
export function difference(time: number, than: number, tickRate: number): string {
  const shown = hundredths(time) - hundredths(than);
  const ticks = Math.round((time - than) * tickRate);
  if (shown === 0 && ticks !== 0) return `${ticks < 0 ? '-' : '+'}${counted(Math.abs(ticks), 'tick')}`;
  return `${ticks === 0 ? '' : ticks < 0 ? '-' : '+'}${(Math.abs(shown) / 100).toFixed(2)}`;
}

export function signed(value: number): string {
  const rounded = Math.round(value);
  return rounded < 0 ? `${rounded}` : `+${rounded}`;
}
