import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MapFolder } from '../lib/map-folder/map-folder.types';
import { HTTP_STORE_TEXT, JSON_TYPE, MAPS_ENDPOINT, REQUEST_LIMIT } from '../lib/map-store/map-store.config';
import { storeRequestSchema } from '../lib/map-store/map-store.schema';
import type { FileNote, MapEvent, StoreRequest } from '../lib/map-store/map-store.schema';
import type { StoreFailure, StoreResult } from '../lib/map-store/map-store.types';
import { refusalOf } from './guard';
import type { GuardOptions } from './guard';
import { ENDPOINT_TEXT } from './vite.config';

export interface EndpointOptions extends GuardOptions {
  readonly folder: MapFolder;
  readonly problems: () => Promise<readonly FileNote[]>;
  /** A page changed a file. Called before that page has its answer. */
  readonly onChange: (event: MapEvent, revision: string | null) => void;
}

type Next = () => void;

const STATUS = { changed: 409, exists: 409, refused: 422, offline: 503 } as const satisfies Record<StoreFailure['reason'], number>;

function answer(response: ServerResponse, status: number, body: StoreResult<unknown>): void {
  response.writeHead(status, {
    'content-type': JSON_TYPE,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(body));
}

function refuse(response: ServerResponse, status: number, message: string): void {
  answer(response, status, { ok: false, reason: 'refused', messages: [message] });
}

/** The text of a request, or null when it is too long. The rest of a long one is read and thrown away. */
async function bodyOf(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    if (!Buffer.isBuffer(chunk)) continue;
    size += chunk.length;
    if (size <= REQUEST_LIMIT) chunks.push(chunk);
    else chunks.length = 0;
  }
  return size > REQUEST_LIMIT ? null : Buffer.concat(chunks).toString('utf8');
}

function parse(text: string): StoreRequest | null {
  try {
    const raw: unknown = JSON.parse(text);
    return storeRequestSchema.safeParse(raw).data ?? null;
  } catch {
    return null;
  }
}

async function carryOut(request: StoreRequest, { folder, problems, onChange }: EndpointOptions): Promise<StoreResult<unknown>> {
  switch (request.do) {
    case 'list':
      return folder.list();
    case 'problems':
      return { ok: true, value: await problems() };
    case 'load':
      return folder.load(request.id);
    case 'save': {
      const { id, text, base, client } = request;
      const saved = await folder.save(id, text, base);
      if (saved.ok) onChange({ id, by: client }, saved.value.revision);
      return saved;
    }
    case 'rename': {
      const { id, to, base, client } = request;
      const renamed = await folder.rename(id, to, base);
      if (renamed.ok) {
        onChange({ id, by: client }, null);
        onChange({ id: to, by: client }, renamed.value.revision);
      }
      return renamed;
    }
    case 'remove': {
      const { id, base, client } = request;
      const removed = await folder.remove(id, base);
      if (removed.ok) onChange({ id, by: client }, null);
      return removed;
    }
    default:
      return request satisfies never;
  }
}

/** Answers the editor. Only the development server has this, never a build. */
export function createEndpoint(options: EndpointOptions): (request: IncomingMessage, response: ServerResponse, next: Next) => void {
  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const refusal = refusalOf(request, options);
    if (refusal !== null) {
      refuse(response, refusal.status, refusal.message);
      return;
    }
    const text = await bodyOf(request);
    const wanted = text === null ? null : parse(text);
    if (wanted === null) {
      if (text === null) refuse(response, 413, HTTP_STORE_TEXT.tooLarge);
      else refuse(response, 400, ENDPOINT_TEXT.request);
      return;
    }
    const result = await carryOut(wanted, options);
    answer(response, result.ok ? 200 : STATUS[result.reason], result);
  }

  return (request, response, next) => {
    if (request.url?.split('?')[0] !== MAPS_ENDPOINT) {
      next();
      return;
    }
    handle(request, response).catch((error: unknown) => {
      // The other side hung up.
      if (response.destroyed || response.headersSent) {
        response.destroy();
        return;
      }
      const code = error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
      refuse(response, 500, ENDPOINT_TEXT.disk(code));
    });
  };
}
