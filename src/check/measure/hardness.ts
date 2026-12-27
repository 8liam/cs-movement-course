import type { Hardness } from '../check.types';
import { HARDNESS } from './hardness.config';

/** The label for a stage. Null when nothing could be tried. */
export function hardnessOf(worked: number, tries: number): Hardness | null {
  if (tries === 0) return null;
  const share = worked / tries;
  return share >= HARDNESS.easy ? 'easy' : share < HARDNESS.hard ? 'hard' : 'medium';
}
