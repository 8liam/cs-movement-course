import { z } from 'zod';

const id = z.string();
const revision = z.string();
/** Names the page that asks, so that it is not told about its own changes. */
const client = z.string().min(1).max(64);

/** What the page may ask for. Whether an id is allowed is for the folder to say. */
export const storeRequestSchema = z.discriminatedUnion('do', [
  z.strictObject({ do: z.literal('list') }),
  z.strictObject({ do: z.literal('problems') }),
  z.strictObject({ do: z.literal('load'), id }),
  z.strictObject({ do: z.literal('save'), client, id, text: z.string(), base: revision.nullable() }),
  z.strictObject({ do: z.literal('rename'), client, id, to: id, base: revision }),
  z.strictObject({ do: z.literal('remove'), client, id, base: revision }),
]);

export type StoreRequest = z.infer<typeof storeRequestSchema>;

const entry = z.object({ id, revision });
const stored = z.object({ id, revision, text: z.string() });

export const failureSchema = z.discriminatedUnion('reason', [
  z.object({ ok: z.literal(false), reason: z.literal('changed'), current: stored.nullable() }),
  z.object({ ok: z.literal(false), reason: z.literal('exists') }),
  z.object({ ok: z.literal(false), reason: z.literal('refused'), messages: z.array(z.string()) }),
  z.object({ ok: z.literal(false), reason: z.literal('offline') }),
]);

/** What there is to say about one file of the project, like `maps/first.json`, in words. */
export interface FileNote {
  readonly file: string;
  readonly messages: readonly string[];
}
const fileNote: z.ZodType<FileNote> = z.object({ file: z.string(), messages: z.array(z.string()) });

export const VALUE_SCHEMAS = {
  list: z.array(entry),
  problems: z.array(fileNote),
  load: stored,
  save: entry,
  rename: entry,
  remove: z.null(),
} as const satisfies Record<StoreRequest['do'], z.ZodType>;

/** `by` is the page that made the change, or null for a change made outside the editor. */
export const mapEventSchema = z.object({ id, by: client.nullable() });
export type MapEvent = z.infer<typeof mapEventSchema>;
