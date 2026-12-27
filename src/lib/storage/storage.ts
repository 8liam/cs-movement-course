import { DEFAULT_SETTINGS } from '@unsurf/cs-movement';
import * as z from 'zod/mini';
import { SENSITIVITY_RANGE } from '../input/view-angles.config';
import type { ScoreKind } from '../room/room.types';
import type { ScoreEvent } from '../sandbox/sandbox.types';
import { DEFAULT_TICK_RATE, FOV_RANGE, STORAGE_KEY, TICK_RATES } from './storage.config';

// Each field falls back on its own, so one bad value never costs the best scores.
const personalSchema = z.object({
  sensitivity: z.catch(
    z.number().check(z.gte(SENSITIVITY_RANGE.min), z.lte(SENSITIVITY_RANGE.max)),
    DEFAULT_SETTINGS.sensitivity,
  ),
  fov: z.catch(
    z.number().check(z.gte(FOV_RANGE.min), z.lte(FOV_RANGE.max)),
    DEFAULT_SETTINGS.fov,
  ),
  tickRate: z.catch(z.union(TICK_RATES.map((rate) => z.literal(rate))), DEFAULT_TICK_RATE),
  /** The best run as a second player beside this one. */
  ghost: z.catch(z.boolean(), true),
});

const scoreSchema = z.number().check(z.positive());

const scoresSchema = z.pipe(
  z.catch(z.record(z.string(), z.unknown()), {}),
  z.transform(keepScores),
);

const savedSchema = z.object({
  personal: z.catch(personalSchema, () => personalSchema.parse({})),
  /**
   * Best score by the hash of the room, as with replays: seconds or units,
   * whichever the room counts. Never with teleports.
   */
  best: scoresSchema,
  /** For runs with teleports, kept when they beat every other run. */
  bestWithTeleports: scoresSchema,
});

/** Settings that belong to the player, not to a room. */
export type PersonalSettings = z.infer<typeof personalSchema>;
export type Saved = z.infer<typeof savedSchema>;
export type BestScores = Pick<Saved, 'best' | 'bestWithTeleports'>;

/** What a room shows as its best scores. */
export interface RoomBest {
  /** Teleports or not. */
  readonly any: number | undefined;
  /** Without a teleport. */
  readonly pro: number | undefined;
}

/** The best scores of a room, by its hash. A room without a hash has none. */
export function bestOf({ best, bestWithTeleports }: BestScores, hash: string | undefined): RoomBest {
  if (hash === undefined) return { any: undefined, pro: undefined };
  const pro = best[hash];
  const other = bestWithTeleports[hash];
  // Only timed rooms have teleports, so lower wins.
  const any = pro === undefined || other === undefined ? (pro ?? other) : Math.min(pro, other);
  return { any, pro };
}

/** Every run can be the best. Runs without teleports also have a best of their own. True when this one is. */
export function keepBest(scores: BestScores, hash: string | undefined, kind: ScoreKind, { value, teleports }: Pick<ScoreEvent, 'value' | 'teleports'>): boolean {
  if (hash === undefined) return false;
  const isPro = teleports === 0;
  const { any, pro } = bestOf(scores, hash);
  const best = isPro ? pro : any;
  if (best !== undefined && (kind === 'distance' ? value <= best : value >= best)) return false;
  (isPro ? scores.best : scores.bestWithTeleports)[hash] = value;
  return true;
}

/** Without a prototype, so that no key finds anything that was not saved. */
function noScores(): Record<string, number> {
  const scores: Record<string, number> = Object.create(null);
  return scores;
}

function keepScores(entries: Record<string, unknown>): Record<string, number> {
  const best = noScores();
  for (const [hash, value] of Object.entries(entries)) {
    const result = scoreSchema.safeParse(value);
    if (result.success) best[hash] = result.data;
  }
  return best;
}

export function defaultSaved(): Saved {
  return { personal: personalSchema.parse({}), best: noScores(), bestWithTeleports: noScores() };
}

/** Falls back to the defaults when nothing was saved, or when it cannot be read. */
export function parseSaved(raw: string | null): Saved {
  if (raw === null) return defaultSaved();
  try {
    const result = savedSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : defaultSaved();
  } catch {
    return defaultSaved();
  }
}

/** Storage can be blocked. The game then plays on and forgets. */
export function loadSaved(): Saved {
  try {
    return parseSaved(localStorage.getItem(STORAGE_KEY));
  } catch {
    return defaultSaved();
  }
}

export function storeSaved(saved: Saved): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Blocked or full: nothing to do about it here.
  }
}
