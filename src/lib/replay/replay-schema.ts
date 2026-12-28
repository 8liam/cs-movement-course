import * as z from 'zod/mini';
import { FILE_FORMAT, REPLAY_LIMITS, REPLAY_VERSION } from './replay.config';

const movementSchema = z.strictObject({
  airAccelerate: z.number().check(z.gte(0), z.lte(REPLAY_LIMITS.airAccelerate)),
  autobhop: z.boolean(),
  bhopSpeedClamp: z.boolean(),
  prestrafe: z.enum(['off', 'free', 'kzt', 'skz']),
  stamina: z.boolean(),
});

export const headerSchema = z.strictObject({
  version: z.literal(REPLAY_VERSION),
  /** For people. The hash decides. */
  map: z.string().check(z.minLength(1), z.maxLength(REPLAY_LIMITS.map)),
  hash: z.string().check(z.regex(/^[0-9a-f]{64}$/)),
  physics: z.string().check(z.minLength(1), z.maxLength(REPLAY_LIMITS.version)),
  tickRate: z.union([z.literal(64), z.literal(128)]),
  /** Degrees for one count of the mouse. */
  unit: z.number().check(z.positive(), z.lte(REPLAY_LIMITS.unit)),
  ticks: z.int().check(z.gte(1), z.lte(REPLAY_LIMITS.ticks)),
  /** Only when the player changed the movement settings of the map. */
  movement: z.optional(movementSchema),
});
export type ReplayHeader = z.infer<typeof headerSchema>;

/** To tell a replay from a newer game apart from a damaged one. */
export const newerSchema = z.object({ version: z.int().check(z.gt(REPLAY_VERSION)) });

export const fileSchema = z.strictObject({
  format: z.literal(FILE_FORMAT),
  version: z.literal(REPLAY_VERSION),
  data: z.string().check(z.maxLength(REPLAY_LIMITS.text)),
});
