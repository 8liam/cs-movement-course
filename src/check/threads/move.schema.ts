import * as z from 'zod/mini';
import type { ProMove } from '../hand/pro-bot.types';
import type { Tuned } from '../measure/ways';
import type { Way } from '../measure/person';
import type { Leg } from '../search/legs';
import type { Lessons } from '../search/explore.types';

const number = z.number();
const maybe = z.exactOptional;
const side = z.enum(['left', 'right']);
const spot = z.tuple([number, number]);
const point = z.tuple([number, number, number]);

const move: z.ZodMiniType<ProMove> = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('flight'),
    runTo: maybe(spot),
    lean: maybe(z.strictObject({ side, angle: number })),
    prestrafe: maybe(z.strictObject({ side, from: number, to: number, wait: number, seconds: number })),
    land: spot,
    strafes: z.array(z.strictObject({ seconds: number, past: number })),
    steer: maybe(number),
    tuck: maybe(number),
    reach: maybe(number),
    glide: maybe(z.boolean()),
    pitch: maybe(number),
    into: z.enum(['ground', 'ladder', 'slide', 'water', 'boost']),
  }),
  z.strictObject({ kind: z.literal('climb'), yaw: number, pitch: number, side, turnSeconds: number, jumpAt: maybe(number) }),
  z.strictObject({ kind: z.literal('slide'), slope: z.int(), line: z.array(z.strictObject({ at: number, width: number })), leave: maybe(number) }),
  z.strictObject({ kind: z.literal('swim'), through: z.array(point), turnSeconds: number, riseFrom: maybe(z.int()) }),
  z.strictObject({ kind: z.literal('wait'), seconds: number }),
]);

const surface = z.nullable(z.int());
const leg: z.ZodMiniType<Leg> = z.strictObject({ move, group: z.string(), from: surface, to: surface, isAir: z.boolean(), rests: z.boolean(), isFloor: z.boolean(), isGoal: z.boolean() });

export const pointSchema = point;
export const legsSchema: z.ZodMiniType<readonly Leg[]> = z.array(leg);
export const lessonsSchema: z.ZodMiniType<Lessons> = z.map(z.string(), z.array(move));

const way = { legs: legsSchema, shares: z.array(number) };
export const waySchema: z.ZodMiniType<Way> = z.strictObject(way);
export const withinSchema = z.tuple([z.int(), z.int()]);
export const tunedSchema: z.ZodMiniType<Tuned> = z.strictObject({ ...way, part: legsSchema, within: withinSchema });
