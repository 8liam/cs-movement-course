import { GAMES } from '@unsurf/cs-movement';
import { z } from 'zod';
import { MODES, TICK_RATES } from '../room/room.config';
import { checkBox, checkHull, checkPlatform, checkRamp, checkStairs, checkWedge, checkWindow } from './part-checks';
import { ID_PATTERN, LIMITS, MAP_VERSION, PRESETS, RISES, SURFACES } from './map-file.config';

/** The + 0 turns a negative zero into a plain one, which JSON has no way to write. */
const between = (low: number, high: number): z.ZodNumber => z.number().min(low).max(high).overwrite((value) => value + 0);
const upTo = (limit: number): z.ZodNumber => between(-limit, limit);
const count = ({ min, max }: { readonly min: number; readonly max: number }): z.ZodNumber => z.int().min(min).max(max);
const text = (most: number): z.ZodString => z.string().min(1).max(most);

const coordinate = upTo(LIMITS.coordinate);
const size = between(LIMITS.leastSize, LIMITS.coordinate);
const point = z.tuple([coordinate, coordinate, coordinate]);
const yaw = upTo(LIMITS.yaw);
const pitch = upTo(LIMITS.pitch);
const fall = upTo(LIMITS.fall);
const steepness = between(LIMITS.leastSize, LIMITS.steepness);
const surface = z.enum(SURFACES);
const rise = z.enum(RISES);

const named = { id: text(LIMITS.id).regex(ID_PATTERN), name: text(LIMITS.name).exactOptional() };
const turned = { yaw: yaw.exactOptional() };
const solid = { ...turned, surface: surface.exactOptional() };
const box = { min: point, max: point };
const across = z.tuple([coordinate, coordinate]);

const spawn = z.strictObject({ at: point, yaw, pitch: pitch.exactOptional() });

const movement = z.strictObject({
  airAccelerate: between(0, LIMITS.airAccelerate),
  autobhop: z.boolean(),
  bhopSpeedClamp: z.boolean(),
  prestrafe: z.enum(['off', 'free', 'kzt', 'skz']),
  stamina: z.boolean(),
  game: z.enum(GAMES).exactOptional(),
});

const part = z.discriminatedUnion('type', [
  z.strictObject({ ...named, type: z.literal('block'), ...box, ...solid }).superRefine(checkBox),
  z
    .strictObject({ ...named, type: z.literal('wedge'), ...box, rise, low: between(0, LIMITS.coordinate).exactOptional(), ...solid })
    .superRefine(checkWedge),
  z
    .strictObject({ ...named, type: z.literal('hull'), points: z.array(point).min(LIMITS.corners.min).max(LIMITS.corners.max), ...solid })
    .superRefine(checkHull),
  z.strictObject({ ...named, type: z.literal('column'), at: point, radius: size, height: size, sides: count(LIMITS.sides), ...solid }),
  z.strictObject({ ...named, type: z.literal('stairs'), ...box, rise, steps: count(LIMITS.steps), ...solid }).superRefine(checkStairs),
  z
    .strictObject({ ...named, type: z.literal('window'), ...box, hole: z.strictObject({ min: across, max: across }), ...solid })
    .superRefine(checkWindow),
  z.strictObject({
    ...named,
    type: z.literal('ramp'),
    at: point,
    ...solid,
    face: z.enum(['left', 'right']),
    length: size,
    fall,
    fallAtEnd: fall.exactOptional(),
    turn: upTo(LIMITS.turn).exactOptional(),
    width: size,
    steepness,
    back: between(0, LIMITS.coordinate).exactOptional(),
  }).superRefine(checkRamp),
  z.strictObject({ ...named, type: z.literal('ladder'), ...box, ...turned }).superRefine(checkBox),
  z.strictObject({ ...named, type: z.literal('water'), ...box, ...turned }).superRefine(checkBox),
  z
    .strictObject({
      ...named,
      type: z.literal('platform'),
      ...box,
      ...solid,
      travel: point,
      seconds: between(LIMITS.travelSeconds.min, LIMITS.travelSeconds.max),
      wait: between(0, LIMITS.platformWait).exactOptional(),
      offset: between(0, LIMITS.platformOffset).exactOptional(),
    })
    .superRefine(checkPlatform),
  z
    .strictObject({
      ...named,
      type: z.literal('booster'),
      ...box,
      ...turned,
      pitch: upTo(LIMITS.boosterPitch).exactOptional(),
      speed: between(LIMITS.boosterSpeed.min, LIMITS.boosterSpeed.max),
    })
    .superRefine(checkBox),
]);

const zone = z.discriminatedUnion('type', [
  z.strictObject({ ...named, type: z.literal('start'), ...box }).superRefine(checkBox),
  z
    .strictObject({
      ...named,
      type: z.literal('stage'),
      ...box,
      spawn,
      fallsBelow: coordinate.exactOptional(),
      isWarp: z.boolean().exactOptional(),
    })
    .superRefine(checkBox),
  z.strictObject({ ...named, type: z.literal('finish'), ...box }).superRefine(checkBox),
  z.strictObject({ ...named, type: z.literal('reset'), ...box }).superRefine(checkBox),
]);

const sign = z.strictObject({
  ...named,
  text: text(LIMITS.text),
  at: point,
  on: z.enum(['floor', 'wall']),
  yaw: yaw.exactOptional(),
  size: between(1, LIMITS.signSize).exactOptional(),
  align: z.enum(['left', 'center', 'right']).exactOptional(),
  tone: z.enum(['ink', 'paper']).exactOptional(),
});

export const mapFileSchema = z.strictObject({
  version: z.literal(MAP_VERSION),
  title: text(LIMITS.title),
  mode: z.enum(MODES),
  author: text(LIMITS.author).exactOptional(),
  movement: z.union([z.enum(PRESETS), movement]),
  tickRate: z.literal(TICK_RATES).exactOptional(),
  prespeed: between(1, LIMITS.prespeed).nullable().exactOptional(),
  checkpoints: z.boolean().exactOptional(),
  spawn,
  killY: coordinate.exactOptional(),
  fallsBelow: coordinate.exactOptional(),
  parts: z.array(part).max(LIMITS.parts),
  zones: z.array(zone).max(LIMITS.zones),
  signs: z.array(sign).max(LIMITS.signs),
});

const keysOf = (options: readonly { readonly shape: { readonly type: z.ZodLiteral }; }[]): Record<string, readonly string[]> =>
  Object.fromEntries(options.map(({ shape }) => [String(shape.type.value), Object.keys(shape)]));

/** What may be written in each thing, for the message about a key that is not among them. */
export const KNOWN_KEYS = {
  map: Object.keys(mapFileSchema.shape),
  parts: keysOf(part.options),
  zones: keysOf(zone.options),
  signs: Object.keys(sign.shape),
  spawn: Object.keys(spawn.shape),
  movement: Object.keys(movement.shape),
  hole: ['min', 'max'],
} as const;
