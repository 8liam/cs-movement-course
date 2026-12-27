import * as z from 'zod/mini';
import { REFUSALS, RESULT_VERSION } from './board.config';
import type { Refusal } from './board.config';
import { BOARD_LIMITS } from './board-file.config';
import { judgedSchema, numberSchema, personSchema } from './board-file';

function isRefusal(name: string): name is Refusal {
  return Object.hasOwn(REFUSALS, name);
}

const refusalSchema = z.pipe(
  z.string().check(z.refine(isRefusal)),
  z.transform((name): Refusal => (isRefusal(name) ? name : 'failed')),
);

const acceptedSchema = z.strictObject({
  version: z.literal(RESULT_VERSION),
  kind: z.literal('accepted'),
  issue: numberSchema,
  user: personSchema,
  run: judgedSchema,
});
const refusedSchema = z.strictObject({
  version: z.literal(RESULT_VERSION),
  kind: z.literal('refused'),
  issue: numberSchema,
  user: personSchema,
  reason: refusalSchema,
});
/** All that goes from the job that reads an issue to the one that may write. */
const resultSchema = z.discriminatedUnion('kind', [acceptedSchema, refusedSchema]);
export type AcceptedRun = z.infer<typeof acceptedSchema>;
export type RunResult = z.infer<typeof resultSchema>;

export function resultText(result: RunResult): string {
  return `${JSON.stringify(result)}\n`;
}

/** Reads a result as if a stranger had written it. Null for anything that is not one, down to a single key. */
export function readResult(text: string): RunResult | null {
  if (text.length > BOARD_LIMITS.resultFile) return null;
  try {
    const result = resultSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
