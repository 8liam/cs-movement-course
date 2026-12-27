import { DEFAULT_SETTINGS } from '@unsurf/cs-movement';
import * as z from 'zod/mini';
import { SENSITIVITY_RANGE } from '../input/view-angles.config';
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
  /** Best score per room id: seconds or units, whichever the room counts. Never with teleports. */
  best: scoresSchema,
  /** For runs with teleports, kept when they beat every other run. */
  bestWithTeleports: scoresSchema,
});

/** Settings that belong to the player, not to a room. */
export type PersonalSettings = z.infer<typeof personalSchema>;
export type Saved = z.infer<typeof savedSchema>;
export type BestScores = Pick<Saved, 'best' | 'bestWithTeleports'>;

/** The best score in a room, teleports or not. Only timed rooms have teleports, so lower wins. */
export function bestOfAll({ best, bestWithTeleports }: BestScores, room: string): number | undefined {
  const pro = best[room];
  const other = bestWithTeleports[room];
  if (pro === undefined || other === undefined) return pro ?? other;
  return Math.min(pro, other);
}

/** Without a prototype: a map may be called "constructor". */
function noScores(): Record<string, number> {
  const scores: Record<string, number> = Object.create(null);
  return scores;
}

function keepScores(entries: Record<string, unknown>): Record<string, number> {
  const best = noScores();
  for (const [room, value] of Object.entries(entries)) {
    const result = scoreSchema.safeParse(value);
    if (result.success) best[room] = result.data;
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
