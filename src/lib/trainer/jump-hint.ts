import { HINT_AIR_TIME, HINT_SHARES, MISTAKES } from './strafe-trainer.config';
import type { Mistake } from './strafe-trainer.config';
import type { JumpStrafes } from './strafe-trainer.types';

/** The one mistake to work on after a jump, or null when none cost much. */
export function hintFor({ ticks, possible, wasted }: Pick<JumpStrafes, 'ticks' | 'possible' | 'wasted'>, tickRate: number): Mistake | null {
  if (ticks < HINT_AIR_TIME * tickRate || possible === 0) return null;
  const weightOf = (mistake: Mistake): number => wasted[mistake] / (HINT_SHARES[mistake] * possible);
  const worst = MISTAKES.reduce((most, mistake) => (weightOf(mistake) > weightOf(most) ? mistake : most));
  return weightOf(worst) >= 1 ? worst : null;
}
