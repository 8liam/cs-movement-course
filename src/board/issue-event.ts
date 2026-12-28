import * as z from 'zod/mini';
import { BOARD_LIMITS } from './board-file.config';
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

const changeSchema = z.object({ pull_request: z.object({ user: z.object({ login: z.string().check(z.maxLength(BOARD_LIMITS.login)) }) }) });

/** Who opened the pull request of an event. It may be the name of a program, such as `some-app[bot]`. */
export function readChangeAuthor(text: string): string {
  return changeSchema.parse(JSON.parse(text)).pull_request.user.login;
}
