import { SHOWN_LENGTH } from './browsers.config.ts';
import type { Answers, Outcome } from './browsers.types.ts';

const FAILED = 'failed in ';

/** What is printed after a run. It is only good when every browser that was asked for ran, and all say the same as Node. */
export function reportOf({ answers }: Answers, outcomes: readonly Outcome[]): { readonly lines: readonly string[]; readonly isGood: boolean } {
  const lines: string[] = [];
  const ran = outcomes.filter((outcome) => outcome.ran);
  const missing = outcomes.filter((outcome) => !outcome.ran);
  let different = 0;
  for (const [name, answer] of answers) {
    const others = ran.filter((outcome) => outcome.answers.get(name) !== answer);
    const isSame = others.length === 0 && !answer.startsWith(FAILED);
    if (!isSame) different++;
    lines.push(`${isSame ? 'same     ' : 'DIFFERENT'}  ${name}  ${answer.slice(0, SHOWN_LENGTH)}`);
    for (const { where, answers: own } of others) lines.push(`             ${where}: ${own.get(name)?.slice(0, SHOWN_LENGTH) ?? 'no answer'}`);
  }
  lines.push('', `Compared with Node ${process.version}: ${ran.map(({ where }) => where).join(', ') || 'no browser'}.`);
  for (const { where, reason } of missing) lines.push(`Not run: ${where}. ${reason}`);
  if (missing.length > 0) lines.push(`${missing.length} of ${outcomes.length} browsers did not run, so nothing is known about them. Name the ones to run with --browsers.`);
  if (different > 0) lines.push(`${different} of ${answers.size} checks are not the same everywhere.`);
  return { lines, isGood: different === 0 && missing.length === 0 && ran.length > 0 };
}
