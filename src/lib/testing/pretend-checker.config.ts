import type { StageMeasure } from '../../check/check.types';

/** Milliseconds each step of a check seems to take. */
export const PRETEND_STEP = 400;
/** What the stages measure, one after the other and from the start again. */
export const PRETEND_MEASURES = [
  { hardness: 'easy', worked: 43, tries: 50 },
  { hardness: 'hard', worked: 4, tries: 50 },
  { hardness: null, worked: 0, tries: 0 },
] as const satisfies readonly Omit<StageMeasure, 'stage'>[];
