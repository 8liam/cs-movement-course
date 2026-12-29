import { DEFAULT_SETTINGS } from '@unsurf/cs-movement';
import * as z from 'zod/mini';
import { personSchema } from '../../board/board-file';
import { SENSITIVITY_RANGE } from '../input/view-angles.config';
import type { ScoreKind } from '../room/room.types';
import type { ScoreEvent } from '../sandbox/sandbox.types';
import { bestStagesSchema, noStages } from './best-stages';
import { FOV_RANGE, STORAGE_KEY } from './storage.config';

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
  /** The best run as a second player beside this one. */
  ghost: z.catch(z.boolean(), true),
  /** What the strafes of each jump were like, beside the speed. */
  trainer: z.catch(z.boolean(), false),
});

const scoreSchema = z.number().check(z.positive());

const scoresSchema = z.pipe(
  z.catch(z.record(z.string(), z.unknown()), {}),
  z.transform(keepScores),
);

const savedSchema = z.object({
  personal: z.catch(personalSchema, () => personalSchema.parse({})),
  /** The number of the player on GitHub, known since a run that they sent was found on a board. */
  person: z.catch(z.nullable(z.int().check(z.gte(1))), null),
  /** Their name there, once they typed it to publish a map. */
  login: z.catch(z.nullable(personSchema.shape.login), null),
  /** Best score without a teleport, by the hash of the room, as with replays: seconds or units, whichever the room counts. */
  pro: scoresSchema,
  /** For runs with teleports. They are a list of their own. */
  tp: scoresSchema,
  /**
   * The same two from before 0.5.0, when players chose the tick rate, so nobody knows which one a score is from. They
   * are shown until the player enters the map. See `settleBest`.
   */
  best: scoresSchema,
  bestWithTeleports: scoresSchema,
  /** Since 0.6.0. */
  stages: bestStagesSchema,
});

/** Settings that belong to the player, not to a room. */
export type PersonalSettings = z.infer<typeof personalSchema>;
export type Saved = z.infer<typeof savedSchema>;
export type BestScores = Pick<Saved, 'pro' | 'tp' | 'best' | 'bestWithTeleports'>;

/** What a room shows as its best scores. */
export interface RoomBest {
  /** Without a teleport. In a room that has no checkpoints that is every run. */
  readonly pro: number | undefined;
  /** With at least one teleport. */
  readonly tp: number | undefined;
}

/** The best scores of a room, by its hash. A room without a hash has none. */
export function bestOf({ pro, tp, best, bestWithTeleports }: BestScores, hash: string | undefined): RoomBest {
  return hash === undefined ? { pro: undefined, tp: undefined } : { pro: pro[hash] ?? best[hash], tp: tp[hash] ?? bestWithTeleports[hash] };
}

function isBetter(value: number, than: number | undefined, kind: ScoreKind): boolean {
  return than === undefined || (kind === 'distance' ? value > than : value < than);
}

/** Runs with and without teleports have a best each. True when this one is. */
export function keepBest(scores: BestScores, hash: string | undefined, kind: ScoreKind, { value, teleports }: Pick<ScoreEvent, 'value' | 'teleports'>): boolean {
  if (hash === undefined) return false;
  const list = teleports === 0 ? scores.pro : scores.tp;
  if (!isBetter(value, list[hash], kind)) return false;
  list[hash] = value;
  return true;
}

/**
 * Call when the best runs of a room are known. Its scores are never worse than those. Times from before 0.5.0 that no
 * run stands for are gone after this, because they may be from another tick rate. True when something changed.
 */
export function settleBest(scores: BestScores, hash: string, kind: ScoreKind, runs: RoomBest): boolean {
  const before = bestOf(scores, hash);
  const old = { pro: scores.best[hash], tp: scores.bestWithTeleports[hash] };
  delete scores.best[hash];
  delete scores.bestWithTeleports[hash];
  for (const name of ['pro', 'tp'] as const) {
    for (const value of [runs[name], kind === 'time' ? undefined : old[name]]) {
      if (value !== undefined && isBetter(value, scores[name][hash], kind)) scores[name][hash] = value;
    }
  }
  const after = bestOf(scores, hash);
  return old.pro !== undefined || old.tp !== undefined || before.pro !== after.pro || before.tp !== after.tp;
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
  return { personal: personalSchema.parse({}), person: null, login: null, pro: noScores(), tp: noScores(), best: noScores(), bestWithTeleports: noScores(), stages: noStages() };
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
