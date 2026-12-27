import { z } from 'zod';
import type { Revision } from '../map-store/map-store.types';
import { DRAFT_PREFIX } from './save.config';

/** Where unsaved work is kept. The localStorage of a browser is one. */
export interface DraftPlace {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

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

/** Unsaved work of each map, for after a crash. A browser can refuse to keep anything, and then there is none. */
export class Drafts {
  private readonly place: DraftPlace;

  constructor(place: DraftPlace) {
    this.place = place;
  }

  read(id: string): Draft | null {
    try {
      const result = draftSchema.safeParse(JSON.parse(this.place.getItem(DRAFT_PREFIX + id) ?? 'null'));
      return result.success ? result.data : null;
    } catch {
      return null;
    }
  }

  /** False when the browser would not keep it. */
  keep(id: string, draft: Draft): boolean {
    try {
      this.place.setItem(DRAFT_PREFIX + id, JSON.stringify(draft));
      return true;
    } catch {
      return false;
    }
  }

  drop(id: string): void {
    try {
      this.place.removeItem(DRAFT_PREFIX + id);
    } catch {
      // Then there was none either.
    }
  }
}
