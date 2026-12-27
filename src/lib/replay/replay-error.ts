import { REPLAY_MESSAGES } from './replay.config';
import type { ReplayProblem } from './replay.config';

/** A replay that is not played, with a message for the person who opened it. */
export class ReplayError extends Error {
  override readonly name = 'ReplayError';
  readonly problem: ReplayProblem;

  /** `cause` is for whoever looks for the reason. It is not shown. */
  constructor(problem: ReplayProblem, cause?: unknown) {
    super(REPLAY_MESSAGES[problem], { cause });
    this.problem = problem;
  }
}
