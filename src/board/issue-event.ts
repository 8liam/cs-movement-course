import * as z from 'zod/mini';
import { numberSchema, personSchema } from './board-file';

const eventSchema = z.object({
  issue: z.object({
    number: numberSchema,
    body: z.nullable(z.string()),
    /** Whoever opened the issue. The run is theirs, whoever edited it since. */
    user: personSchema,
  }),
});
export type IssueEvent = z.infer<typeof eventSchema>;

/** Reads the event that GitHub hands to a workflow. Throws when it is not one of an issue. */
export function readIssueEvent(text: string): IssueEvent {
  return eventSchema.parse(JSON.parse(text));
}
