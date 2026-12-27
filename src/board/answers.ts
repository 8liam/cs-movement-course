import { ANSWERS, REFUSALS } from './board.config';
import type { Refusal } from './board.config';

export interface Answer {
  readonly text: string;
  /** What becomes of the issue. */
  readonly state: 'completed' | 'not_planned' | 'open';
}

/** What an issue is answered with. Null for a run that was stored. Always one of a few fixed texts. */
export function answerFor(reason: Refusal | null): Answer {
  if (reason === null) return { text: ANSWERS.stored, state: 'completed' };
  if (reason === 'failed') return { text: REFUSALS.failed, state: 'open' };
  return { text: `${REFUSALS[reason]}\n\n${ANSWERS.again}`, state: 'not_planned' };
}
