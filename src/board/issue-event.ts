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

/** Whoever opened a pull request. It may be a program, with a name such as `some-app[bot]`. */
const authorSchema = z.object({ id: numberSchema, login: z.string().check(z.maxLength(BOARD_LIMITS.login)) });
export type ChangeAuthor = z.infer<typeof authorSchema>;

const changeSchema = z.object({ pull_request: z.object({ user: authorSchema }) });

/** Reads who opened the pull request of an event. */
export function readChangeAuthor(text: string): ChangeAuthor {
  return changeSchema.parse(JSON.parse(text)).pull_request.user;
}
