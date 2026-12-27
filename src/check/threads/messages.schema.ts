import * as z from 'zod/mini';
import type { Score, Way } from '../measure/person';
import type { Tuned } from '../measure/ways';
import type { FoundWay } from '../search/find-way';
import type { Proof } from '../check.types';
import type { Lessons } from '../search/explore.types';
import { legsSchema, lessonsSchema, pointSchema, tunedSchema, waySchema, withinSchema } from './move.schema';

/** What a thread is told once, at its start. The map comes as the text of its file, and each thread reads that for itself. */
export const setupSchema = z.strictObject({ kind: z.literal('setup'), map: z.string(), tickRate: z.union([z.literal(64), z.literal(128)]) });
export type Setup = z.infer<typeof setupSchema>;

const base = { stage: z.int(), seed: z.int() };
const timed = { ...base, seconds: z.number() };

/** The kinds of work. */
export const taskSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('route'), run: z.string() }),
  z.strictObject({ kind: z.literal('find'), ...timed, more: z.number(), route: z.exactOptional(lessonsSchema) }),
  z.strictObject({ kind: z.literal('join'), seed: z.int(), seconds: z.number(), stages: z.array(legsSchema) }),
  z.strictObject({ kind: z.literal('ease'), ...timed, lessons: lessonsSchema }),
  z.strictObject({ kind: z.literal('tune'), ...timed, legs: legsSchema, within: withinSchema }),
  z.strictObject({ kind: z.literal('piece'), ...timed, before: legsSchema, piece: legsSchema, lessons: lessonsSchema }),
  z.strictObject({ kind: z.literal('merge'), ...base, legs: legsSchema, tuned: z.array(tunedSchema) }),
  z.strictObject({ kind: z.literal('score'), ...base, legs: legsSchema }),
]);
export type Task = z.infer<typeof taskSchema>;
export type TaskKind = Task['kind'];

/** Where a run went. When it is within the limits of a hand it is a proof by itself. */
export type RouteResult = { readonly problem: string } | { readonly proof: Proof | null; readonly route: Lessons };

export interface Results {
  readonly route: RouteResult;
  readonly find: FoundWay;
  readonly join: Proof | null;
  readonly ease: readonly Way[];
  readonly tune: Tuned;
  readonly piece: Way;
  readonly merge: Way;
  readonly score: Score;
}

const proof = z.strictObject({ replay: z.string(), ticks: z.int() });

/** What each kind of work gives. */
export const RESULT_SCHEMAS: { readonly [Kind in TaskKind]: z.ZodMiniType<Results[Kind]> } = {
  route: z.union([z.strictObject({ problem: z.string() }), z.strictObject({ proof: z.nullable(proof), route: lessonsSchema })]),
  find: z.strictObject({ legs: z.nullable(legsSchema), lessons: lessonsSchema, miss: z.nullable(z.strictObject({ from: pointSchema, to: pointSchema, missedBy: z.number() })) }),
  join: z.nullable(proof),
  ease: z.array(waySchema),
  tune: tunedSchema,
  piece: waySchema,
  merge: waySchema,
  score: z.strictObject({ worked: z.int(), tries: z.int() }),
};

export const toThreadSchema = z.discriminatedUnion('kind', [
  setupSchema,
  z.strictObject({ kind: z.literal('work'), id: z.int(), task: taskSchema }),
  z.strictObject({ kind: z.literal('stop'), id: z.int() }),
]);
export type ToThread = z.infer<typeof toThreadSchema>;

export const fromThreadSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('ready'), hash: z.string(), stages: z.int() }),
  /** There is nothing to check. */
  z.strictObject({ kind: z.literal('refused'), message: z.string() }),
  z.strictObject({ kind: z.literal('done'), id: z.int(), result: z.unknown() }),
  /** Something broke in the thread. */
  z.strictObject({ kind: z.literal('broken'), message: z.string() }),
]);
export type FromThread = z.infer<typeof fromThreadSchema>;
