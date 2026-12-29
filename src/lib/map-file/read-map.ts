import type { Plane } from '@unsurf/cs-movement';
import type { Box } from '../geometry/geometry.types';
import { buildRoom } from '../map/map';
import type { LaidParts, RoomId } from '../room/room.types';
import { HUB_ID } from '../room/room.config';
import { placeOf, scanJson } from './json-place';
import type { JsonScan } from './json-place';
import { countSolids, layPart } from './lay-part';
import { joinParts, partBounds, roomWith } from './lay-map';
import { DEFAULTS, ID_PATTERN, LIMITS, LIST_KEYS, MAP_VERSION } from './map-file.config';
import { mapFileSchema } from './map-file.schema';
import type { MapFile, MapPart, MapReading, Problem } from './map-file.types';
import { problemAt, problemsOf } from './problems';
import { PROBLEM_TEXT, SHOWN_LENGTH } from './problems.config';
import { quoted } from './safe-text';
import { isRecord, subjectOf } from './subject';
import { warningsOf } from './warnings';

const BYTE_ORDER_MARK = '\uFEFF';

/** May a map have this id, and so its file this name? */
export function isMapId(id: RoomId): boolean {
  return ID_PATTERN.test(id) && id.length <= LIMITS.id && id !== HUB_ID;
}

function wholeFile(message: string): Problem {
  return { path: '', message };
}

/** Turns the text into a value, or says where it stops being JSON. */
function parse(text: string, scan: JsonScan): { readonly raw: unknown } | { readonly problem: Problem } {
  try {
    const raw: unknown = JSON.parse(text);
    return { raw };
  } catch {
    const { brokenAt, isWhole } = scan;
    if (brokenAt === null) return { problem: wholeFile(isWhole ? PROBLEM_TEXT.tooDeep : PROBLEM_TEXT.cutOff) };
    const { line, column } = placeOf(text, brokenAt);
    return { problem: wholeFile(PROBLEM_TEXT.syntax(line, column)) };
  }
}

/** Looked at before anything else, so that a huge list costs no time. */
function findLongLists(raw: Readonly<Record<string, unknown>>): Problem[] {
  return LIST_KEYS.flatMap((key): Problem[] => {
    const list = raw[key];
    if (!Array.isArray(list) || list.length <= LIMITS[key]) return [];
    return [{ path: key, message: PROBLEM_TEXT.tooMany(key, list.length, LIMITS[key]) }];
  });
}

/** Works on what was written, so that it also finds these when something else is wrong. */
function findSameIds(raw: Readonly<Record<string, unknown>>): Problem[] {
  const owners = new Map<string, string>();
  return LIST_KEYS.flatMap((key) => {
    const list: readonly unknown[] = Array.isArray(raw[key]) ? raw[key] : [];
    return list.flatMap((item, index): Problem[] => {
      const id = isRecord(item) ? item['id'] : undefined;
      if (typeof id !== 'string' || id === '') return [];
      const owner = owners.get(id);
      if (owner === undefined) {
        owners.set(id, subjectOf(key, index, item));
        return [];
      }
      return [problemAt(raw, [key, index, 'id'], () => PROBLEM_TEXT.sameId(quoted(id, LIMITS.id), owner))];
    });
  });
}

function numbersOf({ min, max }: Box): number[] {
  return [...min, ...max];
}

function isFinitePlane({ normal: { x, y, z }, dist }: Plane): boolean {
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && Number.isFinite(dist);
}

/** Lays out one part, or says why it can not be played. */
function tryPart(part: MapPart): LaidParts | string {
  let laid: LaidParts;
  try {
    laid = layPart(part);
  } catch {
    return PROBLEM_TEXT.notSolid;
  }
  const bounds = partBounds(laid);
  const pieces = [...laid.solids, ...laid.ladders, ...laid.water, ...laid.platforms, ...laid.boosters];
  const isFinite = bounds !== null && numbersOf(bounds).every(Number.isFinite) && pieces.every(({ brush }) => brush.planes.every(isFinitePlane));
  if (!isFinite) return PROBLEM_TEXT.notFinite;
  return numbersOf(bounds).some((value) => Math.abs(value) > LIMITS.coordinate) ? PROBLEM_TEXT.tooFar : laid;
}

/** More platforms or boosters than a tick has time for, or null. */
export function crowdOf({ parts }: Pick<MapFile, 'parts'>): { readonly list: 'platforms' | 'boosters'; readonly count: number } | null {
  for (const [list, type] of [['platforms', 'platform'], ['boosters', 'booster']] as const) {
    const count = parts.filter((part) => part.type === type).length;
    if (count > LIMITS[list]) return { list, count };
  }
  return null;
}

/** Lays out the parts and finds what only shows then. */
function layParts(map: MapFile): { readonly laid: readonly LaidParts[]; readonly problems: readonly Problem[] } {
  const count = map.parts.reduce((sum, part) => sum + countSolids(part), 0);
  if (count > LIMITS.solids) return { laid: [], problems: [{ path: 'parts', message: PROBLEM_TEXT.solids(count) }] };
  const crowd = crowdOf(map);
  if (crowd !== null) return { laid: [], problems: [{ path: 'parts', message: PROBLEM_TEXT.movers(crowd.list, crowd.count) }] };
  const laid: LaidParts[] = [];
  const problems: Problem[] = [];
  for (const [index, part] of map.parts.entries()) {
    const result = tryPart(part);
    if (typeof result === 'string') problems.push(problemAt(map, ['parts', index], () => result));
    else laid.push(result);
  }
  return { laid, problems };
}

function fail(...problems: readonly Problem[]): MapReading {
  return { ok: false, problems };
}

/** Reads the text of a map file. Gives the map, or everything that is wrong with it at once. */
export function readMap(text: string): MapReading {
  const bytes = text.length > LIMITS.file ? text.length : new TextEncoder().encode(text).length;
  if (bytes > LIMITS.file) return fail(wholeFile(PROBLEM_TEXT.fileSize(bytes)));
  const json = text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text;
  const scan = scanJson(json);
  const parsed = parse(json, scan);
  if ('problem' in parsed) return fail(parsed.problem);
  const { raw } = parsed;
  if (!isRecord(raw)) return fail(wholeFile(PROBLEM_TEXT.notMap));
  const { version } = raw;
  if (typeof version === 'number' && version > MAP_VERSION) return fail({ path: 'version', message: PROBLEM_TEXT.newer(version) });
  // Which of the two was meant nobody knows, so nothing else is said about such a file.
  const { repeated } = scan;
  if (repeated.length > 0) return { ok: false, problems: repeated.map(({ key, line }) => wholeFile(PROBLEM_TEXT.sameKey(quoted(key, SHOWN_LENGTH), line))) };
  const longLists = findLongLists(raw);
  if (longLists.length > 0) return fail(...longLists);

  const result = mapFileSchema.safeParse(raw);
  const problems = [...(result.success ? [] : problemsOf(result.error.issues, raw)), ...findSameIds(raw)];
  if (!result.success || problems.length > 0) return { ok: false, problems };
  const map: MapFile = result.data;
  const { laid, problems: layProblems } = layParts(map);
  if (layProblems.length > 0) return { ok: false, problems: layProblems };
  return { ok: true, map, warnings: warningsOf(map, buildRoom(roomWith(DEFAULTS.id, map, joinParts(laid)))) };
}
