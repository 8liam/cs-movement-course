import type { z } from 'zod';
import { HTTP_STORE_TEXT, JSON_TYPE, MAPS_ENDPOINT, REQUEST_LIMIT, STORE_EVENTS, TOKEN_HEADER } from './map-store.config';
import { VALUE_SCHEMAS, failureSchema, mapEventSchema } from './map-store.schema';
import type { FileNote, StoreRequest } from './map-store.schema';
import type { MapStore, StoreFailure, StoreResult } from './map-store.types';

/** The part of `import.meta.hot` that is needed: it brings what the server sends by itself. */
export interface Push {
  on(event: string, callback: (data: unknown) => void): void;
  off(event: string, callback: (data: unknown) => void): void;
}

export interface HttpMapStoreOptions {
  /** The secret the server gave to this page. */
  readonly token: string;
  readonly push: Push;
  /** The address of the server, when it is not the one the page came from. */
  readonly origin?: string;
}

export interface HttpMapStore extends MapStore {
  /** What is wrong with the files of the project, also those that `list` leaves out. */
  problems(): Promise<StoreResult<readonly FileNote[]>>;
}

const OFFLINE: StoreFailure = { ok: false, reason: 'offline' };

/** Keeps maps in the project's folder, through the development server. */
export function createHttpMapStore({ token, push, origin = '' }: HttpMapStoreOptions): HttpMapStore {
  const client = crypto.randomUUID();

  async function ask<Value>(request: StoreRequest, schema: z.ZodType<Value>): Promise<StoreResult<Value>> {
    const body = new TextEncoder().encode(JSON.stringify(request));
    if (body.length > REQUEST_LIMIT) return { ok: false, reason: 'refused', messages: [HTTP_STORE_TEXT.tooLarge] };
    let answer: unknown;
    try {
      const response = await fetch(origin + MAPS_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': JSON_TYPE, [TOKEN_HEADER]: token },
        body,
      });
      answer = await response.json();
    } catch {
      return OFFLINE;
    }
    const failure = failureSchema.safeParse(answer);
    if (failure.success) return failure.data;
    const value = schema.safeParse(typeof answer === 'object' && answer !== null && 'value' in answer ? answer.value : undefined);
    // Something answered, but it was not the server of a course.
    return value.success ? { ok: true, value: value.data } : OFFLINE;
  }

  return {
    list: () => ask({ do: 'list' }, VALUE_SCHEMAS.list),
    problems: () => ask({ do: 'problems' }, VALUE_SCHEMAS.problems),
    load: (id) => ask({ do: 'load', id }, VALUE_SCHEMAS.load),
    save: (id, text, base) => ask({ do: 'save', client, id, text, base }, VALUE_SCHEMAS.save),
    rename: (id, to, base) => ask({ do: 'rename', client, id, to, base }, VALUE_SCHEMAS.rename),
    remove: (id, base) => ask({ do: 'remove', client, id, base }, VALUE_SCHEMAS.remove),
    watch: (onChange) => {
      const onEvent = (data: unknown): void => {
        const event = mapEventSchema.safeParse(data);
        if (event.success && event.data.by !== client) onChange(event.data.id);
      };
      push.on(STORE_EVENTS.map, onEvent);
      return () => push.off(STORE_EVENTS.map, onEvent);
    },
  };
}
