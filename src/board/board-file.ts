import * as z from 'zod/mini';
import { _default as withDefault } from 'zod/mini';
import { isMapId } from '../lib/map-file/read-map';
import { TICK_RATES } from '../lib/room/room.config';
import {
  BOARD_LIMITS,
  BOARD_VERSION,
  DAY_PATTERN,
  FIRST_LIST_IDS,
  HASH_PATTERN,
  LIST_IDS,
  LOGIN_PATTERN,
  RUN_PATTERN,
} from './board-file.config';
import { LONGEST_NAME, readName } from './board-map';

/** Whole numbers from GitHub: the id of a person, the number of an issue. */
export const numberSchema = z.int().check(z.gte(1));
export const hashSchema = z.string().check(z.regex(HASH_PATTERN));
/** `some-one/long-bend` */
export const mapNameSchema = z.string().check(z.maxLength(LONGEST_NAME), z.refine((name) => readName(name) !== null));
/** Boards and runs from before maps had an owner still say only `long-bend`. */
const oldNameSchema = z.union([mapNameSchema, z.string().check(z.refine(isMapId))]);
export const listIdSchema = z.enum(LIST_IDS);
export type ListId = z.infer<typeof listIdSchema>;

export const personSchema = z.object({
  /** Stays when somebody changes their name, so it decides whose run it is. */
  id: numberSchema,
  login: z.string().check(z.maxLength(BOARD_LIMITS.login), z.regex(LOGIN_PATTERN)),
});
export type Person = z.infer<typeof personSchema>;

const countSchema = z.int().check(z.gte(0), z.lte(BOARD_LIMITS.ticks));
const daySchema = z.string().check(z.regex(DAY_PATTERN));

/** What a list says about a run. */
export const entrySchema = z.object({
  user: personSchema,
  /** The official time: the clock in ticks. */
  ticks: z.int().check(z.gte(1), z.lte(BOARD_LIMITS.ticks)),
  falls: countSchema,
  teleports: countSchema,
  /** The issue that the run came with. */
  issue: numberSchema,
  /** The day it was stored, in UTC. */
  day: daySchema,
});
export type BoardEntry = z.infer<typeof entrySchema>;

const listSchema = z.object({
  /** All people in the list, also those who are not shown. */
  count: z.int().check(z.gte(0)),
  runs: z.array(entrySchema).check(z.maxLength(BOARD_LIMITS.shown)),
});
/** Boards from before there was this tick rate do not have it. */
const laterListSchema = withDefault(listSchema, () => ({ count: 0, runs: [] }));

export const boardSchema = z.object({
  version: z.literal(BOARD_VERSION),
  map: oldNameSchema,
  /** Which version of the map this is, counted from 1. Boards from before 0.4.0 do not say. */
  mapVersion: z.optional(z.int().check(z.gte(1))),
  hash: hashSchema,
  physics: z.string().check(z.minLength(1), z.maxLength(BOARD_LIMITS.version)),
  rules: z.int().check(z.gte(1)),
  /** Closed boards belong to an older version of the map or of the game. They stay, and take no more runs. */
  isOpen: z.boolean(),
  note: z.string().check(z.maxLength(BOARD_LIMITS.note)),
  lists: z.object({
    '64': listSchema,
    '128': listSchema,
    '64-teleports': listSchema,
    '128-teleports': listSchema,
    '66': laterListSchema,
    '100': laterListSchema,
    '66-teleports': laterListSchema,
    '100-teleports': laterListSchema,
  }),
});
export type Board = z.infer<typeof boardSchema>;

/** What a judged run is, apart from who made it. */
export const judgedSchema = z.object({
  map: mapNameSchema,
  hash: hashSchema,
  tickRate: z.union(TICK_RATES.map((rate) => z.literal(rate))),
  ticks: entrySchema.shape.ticks,
  falls: countSchema,
  teleports: countSchema,
  /** Over the decoded ticks. The same run written as other text has the same print. */
  print: hashSchema,
  /** What `encodeReplay` gave. */
  data: z.string().check(z.maxLength(BOARD_LIMITS.run), z.regex(RUN_PATTERN)),
});
export type JudgedRun = z.infer<typeof judgedSchema>;

/** The best run of one person in one list. */
export const runFileSchema = z.object({
  version: z.literal(BOARD_VERSION),
  user: personSchema,
  issue: numberSchema,
  /** Higher than that of any run that was on the board when this one came. An old issue can bring a new run. */
  order: numberSchema,
  day: daySchema,
  ...judgedSchema.shape,
  map: oldNameSchema,
});
export type RunFile = z.infer<typeof runFileSchema>;

/** How many runs of a person were stored on their last day. */
export const personFileSchema = z.object({
  version: z.literal(BOARD_VERSION),
  day: daySchema,
  stored: z.int().check(z.gte(0)),
});
export type PersonFile = z.infer<typeof personFileSchema>;

/** Runs that a maintainer took away, so that they are not sent again. */
export const removedFileSchema = z.object({
  version: z.literal(BOARD_VERSION),
  prints: z.array(hashSchema),
});
export type RemovedFile = z.infer<typeof removedFileSchema>;

/** Whose folder in `maps/` this is. The name of an account can change and go to somebody else. Its number can not. */
export const ownerFileSchema = z.object({
  version: z.literal(BOARD_VERSION),
  id: numberSchema,
});
export type OwnerFile = z.infer<typeof ownerFileSchema>;

/** The list a run belongs to. */
export function listOf({ tickRate, teleports }: Pick<JudgedRun, 'tickRate' | 'teleports'>): ListId {
  return teleports === 0 ? `${tickRate}` : `${tickRate}-teleports`;
}

/** The list of a map for runs with or without teleports. */
export function listIdOf(tickRate: JudgedRun['tickRate'], kind: 'pro' | 'tp'): ListId {
  return listOf({ tickRate, teleports: kind === 'pro' ? 0 : 1 });
}

/** Without the lists that came later and are empty. */
function writtenLists(lists: Board['lists']): Partial<Board['lists']> {
  return Object.fromEntries(Object.entries(lists).filter(([id, { count }]) => count > 0 || FIRST_LIST_IDS.some((first) => first === id)));
}

/** The text of any file here, so that a change to one run is a small change to a file. */
export function fileText(content: Board | RunFile | PersonFile | OwnerFile | RemovedFile): string {
  return `${JSON.stringify('lists' in content ? { ...content, lists: writtenLists(content.lists) } : content, null, 2)}\n`;
}
