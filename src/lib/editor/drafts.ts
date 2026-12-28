import { z } from 'zod';
import type { Revision } from '../map-store/map-store.types';
import { DRAFT_PREFIX, PAGE_MARK } from './save.config';

/** Where unsaved work is kept. The localStorage of a browser is one. */
export type DraftPlace = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

const draftSchema = z.object({
  text: z.string(),
  base: z.string().nullable(),
  /** Milliseconds since 1970. */
  at: z.number(),
});

/** Work that was not in the file yet. */
export interface Draft {
  readonly text: string;
  /** The state of the file that it began with. */
  readonly base: Revision | null;
  readonly at: number;
}

/** A draft that some page left behind. */
export interface KeptDraft extends Draft {
  readonly key: string;
}

/**
 * Unsaved work of each map, for after a crash. Every open page has a copy of its own, so that two of them with
 * the same map never throw away what the other one kept. A browser can refuse to keep anything, and then there
 * is none.
 */
export class Drafts {
  /** Throws where the browser blocks storage, so it is asked for each time. */
  private readonly open: () => DraftPlace;
  private readonly page: string;

  constructor(open: () => DraftPlace = () => localStorage, page = randomName()) {
    this.open = open;
    this.page = page;
  }

  /** What was kept of a map by any page, the newest first. */
  all(id: string): readonly KeptDraft[] {
    try {
      const place = this.open();
      return this.keysOf(place, id)
        .flatMap((key) => {
          const draft = parseDraft(place.getItem(key));
          return draft === null ? [] : [{ ...draft, key }];
        })
        .toSorted((a, b) => b.at - a.at);
    } catch {
      return [];
    }
  }

  /** False when the browser would not keep it. */
  keep(id: string, draft: Draft): boolean {
    try {
      this.open().setItem(this.ownKey(id), JSON.stringify(draft));
      return true;
    } catch {
      return false;
    }
  }

  /** Forgets what this page kept. */
  drop(id: string): void {
    this.forget(this.ownKey(id));
  }

  /** Forgets one draft, whichever page it is from. */
  forget(key: string): void {
    try {
      this.open().removeItem(key);
    } catch {
      // Then there was none either.
    }
  }

  /** Forgets everything of a map, because it is gone or another one has its id now. */
  dropAll(id: string): void {
    try {
      const place = this.open();
      for (const key of this.keysOf(place, id)) place.removeItem(key);
    } catch {
      // Then there was none either.
    }
  }

  private ownKey(id: string): string {
    return DRAFT_PREFIX + id + PAGE_MARK + this.page;
  }

  /** Versions before 0.3.0 had one draft for each map, without a page behind it. */
  private keysOf(place: DraftPlace, id: string): readonly string[] {
    const all = Array.from({ length: place.length }, (_, index) => place.key(index) ?? '');
    return all.filter((key) => key === DRAFT_PREFIX + id || key.startsWith(DRAFT_PREFIX + id + PAGE_MARK));
  }
}

/** `crypto.randomUUID` is missing on a page that is not from localhost and has no https. */
function randomName(): string {
  return Array.from(crypto.getRandomValues(new Uint32Array(2)), (part) => part.toString(36)).join('');
}

function parseDraft(raw: string | null): Draft | null {
  try {
    const result = draftSchema.safeParse(JSON.parse(raw ?? 'null'));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
