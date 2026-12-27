import type * as z from 'zod/mini';
import { BOARDS_FOLDER, BOARD_BRANCH, BOARD_LIMITS, FILE_EXTENSION, RUNS_FOLDER } from './board-file.config';
import { boardSchema, listOf, runFileSchema } from './board-file';
import type { Board, ListId, RunFile } from './board-file';
import { FORM_FILE, FORM_TITLE, RAW_ADDRESS, SITE_ADDRESS, SOURCE_KEEP_MS, SOURCE_TIMEOUT_MS } from './board-source.config';

/**
 * missing: the repository has no such file. offline: no answer that can be used.
 * broken: there is a file, and it is not what it should be.
 */
export type SourceProblem = 'missing' | 'offline' | 'broken';
export type Found<Content> = { readonly ok: true; readonly value: Content } | { readonly ok: false; readonly reason: SourceProblem };

/** The boards as the game sees them. */
export interface BoardSource {
  board(hash: string): Promise<Found<Board>>;
  run(hash: string, list: ListId, person: number): Promise<Found<RunFile>>;
  /** The page where a run of this map is sent, with the map filled in. The run is too long for an address. */
  formAddress(map: string): string;
}

export type Fetch = (address: string, options: RequestInit) => Promise<Response>;

/** Reads no further than the limit, whatever the server says about the length. Null when there is more. */
async function readLimited(response: Response, limit: number): Promise<string | null> {
  const reader = response.body?.getReader();
  if (reader === undefined) return null;
  const decoder = new TextDecoder();
  let text = '';
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    length += value.length;
    if (length > limit) {
      reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

function parse<Content>(text: string | null, schema: z.ZodMiniType<Content>): Found<Content> {
  try {
    const result = schema.safeParse(JSON.parse(text ?? ''));
    return result.success ? { ok: true, value: result.data } : { ok: false, reason: 'broken' };
  } catch {
    return { ok: false, reason: 'broken' };
  }
}

/** Reads boards from a repository on GitHub, which is written as `owner/repository`. Never throws. */
export function createBoardSource(repository: string, ask: Fetch = (address, options) => fetch(address, options), now: () => number = Date.now): BoardSource {
  const boards = new Map<string, { readonly until: number; readonly found: Promise<Found<Board>> }>();

  async function get<Content>(path: string, limit: number, schema: z.ZodMiniType<Content>): Promise<Found<Content>> {
    try {
      const response = await ask(`${RAW_ADDRESS}/${repository}/${BOARD_BRANCH}/${path}${FILE_EXTENSION}`, {
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
      });
      if (response.status === 404) return { ok: false, reason: 'missing' };
      if (!response.ok) return { ok: false, reason: 'offline' };
      return parse(await readLimited(response, limit), schema);
    } catch {
      return { ok: false, reason: 'offline' };
    }
  }

  async function getBoard(hash: string): Promise<Found<Board>> {
    const found = await get(`${BOARDS_FOLDER}/${hash}`, BOARD_LIMITS.boardFile, boardSchema);
    // No answer may be over in a moment. Anything else stays the same for a while.
    if (!found.ok && found.reason === 'offline') boards.delete(hash);
    return found.ok && found.value.hash !== hash ? { ok: false, reason: 'broken' } : found;
  }

  async function getRun(hash: string, list: ListId, person: number): Promise<Found<RunFile>> {
    const found = await get(`${RUNS_FOLDER}/${hash}/${list}/${person}`, BOARD_LIMITS.runFile, runFileSchema);
    const isIt = !found.ok || (found.value.hash === hash && listOf(found.value) === list && found.value.user.id === person);
    return isIt ? found : { ok: false, reason: 'broken' };
  }

  return {
    board: (hash) => {
      const kept = boards.get(hash);
      if (kept !== undefined && kept.until > now()) return kept.found;
      const found = getBoard(hash);
      boards.set(hash, { until: now() + SOURCE_KEEP_MS, found });
      return found;
    },
    run: getRun,
    formAddress: (map) => `${SITE_ADDRESS}/${repository}/issues/new?${new URLSearchParams({ template: FORM_FILE, title: FORM_TITLE + map, map }).toString()}`,
  };
}
