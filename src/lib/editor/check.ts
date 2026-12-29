import { partBounds } from '../map-file/lay-map';
import { LIMITS, LIST_KEYS } from '../map-file/map-file.config';
import { countSolids } from '../map-file/lay-part';
import { mapFileSchema } from '../map-file/map-file.schema';
import type { MapFile, MapPart, MapSign, MapSpawn, MapZone, Problem } from '../map-file/map-file.types';
import { problemsOf } from '../map-file/problems';
import { crowdOf } from '../map-file/read-map';
import type { ListKey } from '../map-file/subject';
import { laidPart } from './bounds';
import { EDITOR_TEXT } from './editor.config';

const { shape } = mapFileSchema;
const partSchema = shape.parts.element;
const zoneSchema = shape.zones.element;
const signSchema = shape.signs.element;
const topSchema = mapFileSchema.omit({ parts: true, zones: true, signs: true });

/** The items of maps that were checked. Nothing in a map ever changes, so once is enough. */
const FINE = new WeakSet<object>();

type Issues = Parameters<typeof problemsOf>[0];

export type Reading<Value> = { readonly ok: true; readonly value: Value } | { readonly ok: false; readonly problems: readonly Problem[] };

function complain(list: ListKey, raw: unknown, issues: Issues): { readonly ok: false; readonly problems: readonly Problem[] } {
  // As if it were the only one in a map, so that the message names it.
  const placed = issues.map((issue) => ({ ...issue, path: [list, 0, ...issue.path] }));
  return { ok: false, problems: problemsOf(placed, { [list]: [raw] }) };
}

/** Also for what is not a number, which is not close to anything. */
function isTooFar(part: MapPart): boolean {
  const { laid, bounds } = laidPart(part);
  const { min, max } = partBounds(laid) ?? bounds;
  return [...min, ...max].some((value) => !(Math.abs(value) <= LIMITS.coordinate));
}

/** Checks one part on its own. Everything that is wrong comes in words for people. */
export function readPart(raw: unknown): Reading<MapPart> {
  const result = partSchema.safeParse(raw);
  if (!result.success) return complain('parts', raw, result.error.issues);
  const value: MapPart = result.data;
  const say = (message: string): Reading<MapPart> => ({ ok: false, problems: [{ partId: value.id, path: '', message }] });
  try {
    return isTooFar(value) ? say(EDITOR_TEXT.tooFar) : { ok: true, value };
  } catch {
    // The numbers are fine one by one, but no solid comes out of them.
    return say(EDITOR_TEXT.noShape);
  }
}

export function readZone(raw: unknown): Reading<MapZone> {
  const result = zoneSchema.safeParse(raw);
  return result.success ? { ok: true, value: result.data } : complain('zones', raw, result.error.issues);
}

export function readSign(raw: unknown): Reading<MapSign> {
  const result = signSchema.safeParse(raw);
  return result.success ? { ok: true, value: result.data } : complain('signs', raw, result.error.issues);
}

export function readSpawn(raw: unknown): Reading<MapSpawn> {
  const result = shape.spawn.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  const issues = result.error.issues.map((issue) => ({ ...issue, path: ['spawn', ...issue.path] }));
  return { ok: false, problems: problemsOf(issues, { spawn: raw }) };
}

/** Everything of a map but what is in its lists. */
export function readSettings(raw: Readonly<Record<string, unknown>>): Reading<Omit<MapFile, ListKey>> {
  const { parts: _parts, zones: _zones, signs: _signs, ...top } = raw;
  const result = topSchema.safeParse(top);
  return result.success ? { ok: true, value: result.data } : { ok: false, problems: problemsOf(result.error.issues, top) };
}

function* newProblems(map: MapFile): Generator<string> {
  for (const [items, read] of [[map.parts, readPart], [map.zones, readZone], [map.signs, readSign]] as const) {
    for (const item of items) {
      if (FINE.has(item)) continue;
      const reading = read(item);
      if (!reading.ok) yield* reading.problems.map(({ message }) => message);
      else FINE.add(item);
    }
  }
}

function sameId(map: MapFile): string | null {
  const ids = new Set<string>();
  for (const list of LIST_KEYS) {
    for (const { id } of map[list]) {
      if (ids.has(id)) return id;
      ids.add(id);
    }
  }
  return null;
}

/**
 * What keeps `map` from being one that can be saved, in words, or null. `before` was fine, so only what is
 * new is looked at. That makes it quick enough to ask on every step of a drag.
 */
export function findProblem(before: MapFile, map: MapFile): string | null {
  const isTopNew = map.spawn !== before.spawn || Object.keys(map).length !== Object.keys(before).length ||
    Object.entries(map).some(([key, value]) => typeof value !== 'object' && value !== Reflect.get(before, key)) ||
    map.movement !== before.movement;
  if (isTopNew) {
    const reading = readSettings(map);
    if (!reading.ok) return reading.problems[0]?.message ?? null;
  }
  for (const list of LIST_KEYS) if (map[list].length > LIMITS[list]) return EDITOR_TEXT.tooMany(list, LIMITS[list]);
  const [first] = newProblems(map);
  if (first !== undefined) return first;
  const hasNewItems = LIST_KEYS.some((list) => map[list].length > before[list].length);
  const taken = hasNewItems ? sameId(map) : null;
  if (taken !== null) return EDITOR_TEXT.sameId(taken);
  if (map.parts !== before.parts) {
    const solids = map.parts.reduce((sum, part) => sum + countSolids(part), 0);
    if (solids > LIMITS.solids) return EDITOR_TEXT.tooManySolids(LIMITS.solids);
    const crowd = crowdOf(map);
    if (crowd !== null) return EDITOR_TEXT.tooMany(crowd.list, LIMITS[crowd.list]);
  }
  return null;
}

/** Remembers that this map was read without an error. */
export function trustMap({ parts, zones, signs }: MapFile): void {
  for (const item of [...parts, ...zones, ...signs]) FINE.add(item);
}
