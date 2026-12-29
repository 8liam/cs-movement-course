import { length } from '../geometry/vector';
import type { Point } from '../geometry/geometry.types';
import { LIMITS } from '../map-file/map-file.config';
import type { MapPart, PartOf } from '../map-file/map-file.types';
import { plusPoint } from './exact';

export type PlatformPart = PartOf<'platform'>;
export type BoosterPart = PartOf<'booster'>;

/** The platform with the end of its way somewhere else. The time it takes stays, so a longer way is a faster one. */
export function moveEnd(part: PlatformPart, by: Point): PlatformPart {
  return { ...part, travel: plusPoint(part.travel, by) };
}

export function platformSpeed({ travel, seconds }: Pick<PlatformPart, 'travel' | 'seconds'>): number {
  return length(travel) / seconds;
}

/** Seconds until it is where it began, and goes the same way again. */
export function roundOf({ seconds, wait = 0 }: Pick<PlatformPart, 'seconds' | 'wait'>): number {
  return 2 * (seconds + wait);
}

/** The booster pushing more up or down. Level is left out of the file. */
export function aimUp(part: BoosterPart, pitch: number): BoosterPart {
  const { pitch: _old, ...level } = part;
  const next = Math.max(-LIMITS.boosterPitch, Math.min(LIMITS.boosterPitch, pitch)) + 0;
  return next === 0 ? level : { ...level, pitch: next };
}

/** The platforms among some parts. */
export function platformsIn(parts: readonly MapPart[]): readonly PlatformPart[] {
  return parts.filter((part) => part.type === 'platform');
}
