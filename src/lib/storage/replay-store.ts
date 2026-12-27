import * as z from 'zod/mini';
import { REPLAY_LIMITS } from '../replay/replay.config';
import { REPLAYS_MAX_TEXT, REPLAY_KEY_PREFIX } from './storage.config';

const entrySchema = z.object({
  /** Milliseconds, to know which one is oldest. */
  savedAt: z.number().check(z.gte(0)),
  /** What `encodeReplay` gave. It is read and played again before anyone relies on it. */
  data: z.string().check(z.minLength(1), z.maxLength(REPLAY_LIMITS.text)),
});
type Entry = z.infer<typeof entrySchema>;

export type ReplayStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

function parseEntry(raw: string | null): Entry | null {
  if (raw === null) return null;
  try {
    const result = entrySchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** The best run of every map, by the hash of the map. Works without storage too: then nothing is kept. */
export class ReplayStore {
  /** Throws where the browser blocks storage, so it is asked for each time. */
  private readonly open: () => ReplayStorage;

  constructor(open: () => ReplayStorage = () => localStorage) {
    this.open = open;
  }

  read(hash: string): string | null {
    try {
      return parseEntry(this.open().getItem(REPLAY_KEY_PREFIX + hash))?.data ?? null;
    } catch {
      return null;
    }
  }

  remove(hash: string): void {
    try {
      this.open().removeItem(REPLAY_KEY_PREFIX + hash);
    } catch {
      // Blocked, so there is nothing to remove.
    }
  }

  /** Makes room by dropping the oldest runs of other maps. False when it could not be kept, and then the others stay. */
  write(hash: string, data: string, now: number): boolean {
    const key = REPLAY_KEY_PREFIX + hash;
    const text = JSON.stringify({ savedAt: now, data } satisfies Entry);
    try {
      const storage = this.open();
      const others = this.oldestFirst(storage).filter((other) => other.key !== key);
      const dropped: { key: string; raw: string }[] = [];
      let used = others.reduce((sum, { raw }) => sum + raw.length, text.length);
      for (;;) {
        if (used <= REPLAYS_MAX_TEXT && this.tryWrite(storage, key, text)) return true;
        const oldest = others.shift();
        if (oldest === undefined) {
          for (const other of dropped) this.tryWrite(storage, other.key, other.raw);
          return false;
        }
        storage.removeItem(oldest.key);
        dropped.push(oldest);
        used -= oldest.raw.length;
      }
    } catch {
      return false;
    }
  }

  private tryWrite(storage: ReplayStorage, key: string, text: string): boolean {
    try {
      storage.setItem(key, text);
      return true;
    } catch {
      return false;
    }
  }

  private oldestFirst(storage: ReplayStorage): { key: string; raw: string; savedAt: number }[] {
    return Array.from({ length: storage.length }, (_, index) => storage.key(index))
      .filter((key) => key?.startsWith(REPLAY_KEY_PREFIX) === true)
      .map((key) => key ?? '')
      .map((key) => {
        const raw = storage.getItem(key) ?? '';
        return { key, raw, savedAt: parseEntry(raw)?.savedAt ?? 0 };
      })
      .toSorted((a, b) => a.savedAt - b.savedAt);
  }
}
