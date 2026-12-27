import type { Box } from '../geometry/geometry.types';
import type { RoomId } from '../room/room.types';
import { HUB_ID } from '../room/room.config';
import { brokenAt, placeOf } from './json-place';
import { countSolids, layPart } from './lay-part';
import { layMap, partBounds } from './lay-map';
import { ID_PATTERN, LIMITS, LIST_KEYS, MAP_VERSION } from './map-file.config';
import { mapFileSchema } from './map-file.schema';
import type { MapFile, MapReading, Problem } from './map-file.types';
import { problemAt, problemsOf } from './problems';
import { PROBLEM_TEXT } from './problems.config';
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
function parse(text: string): { readonly raw: unknown } | { readonly problem: Problem } {
  try {
    const raw: unknown = JSON.parse(text);
    return { raw };
  } catch {
    const offset = brokenAt(text);
    if (offset === null) return { problem: wholeFile(PROBLEM_TEXT.cutOff) };
    const { line, column } = placeOf(text, offset);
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
      return [problemAt(raw, [key, index, 'id'], () => PROBLEM_TEXT.sameId(id, owner))];
    });
  });
}

function isTooFar({ min, max }: Box): boolean {
  return [...min, ...max].some((value) => Math.abs(value) > LIMITS.coordinate);
}

/** What only shows when the parts are laid out. */
function findTooLarge(map: MapFile): Problem[] {
  const count = map.parts.reduce((sum, part) => sum + countSolids(part), 0);
  if (count > LIMITS.solids) return [{ path: 'parts', message: PROBLEM_TEXT.solids(count) }];
  return map.parts.flatMap((part, index): Problem[] => {
    // The corners of all others are written in the file.
    const mayReach = part.type === 'ramp' || part.type === 'column' || part.yaw !== undefined;
    const bounds = mayReach ? partBounds(layPart(part)) : null;
    return bounds !== null && isTooFar(bounds) ? [problemAt(map, ['parts', index], () => PROBLEM_TEXT.tooFar)] : [];
  });
}

function fail(...problems: readonly Problem[]): MapReading {
  return { ok: false, problems };
}

/** Reads the text of a map file. Gives the map, or everything that is wrong with it at once. */
export function readMap(text: string): MapReading {
  const bytes = text.length > LIMITS.file ? text.length : new TextEncoder().encode(text).length;
  if (bytes > LIMITS.file) return fail(wholeFile(PROBLEM_TEXT.fileSize(bytes)));
  const parsed = parse(text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text);
  if ('problem' in parsed) return fail(parsed.problem);
  const { raw } = parsed;
  if (!isRecord(raw)) return fail(wholeFile(PROBLEM_TEXT.notMap));
  const { version } = raw;
  if (typeof version === 'number' && version > MAP_VERSION) return fail({ path: 'version', message: PROBLEM_TEXT.newer(version) });
  const longLists = findLongLists(raw);
  if (longLists.length > 0) return fail(...longLists);

  const result = mapFileSchema.safeParse(raw);
  const problems = [...(result.success ? [] : problemsOf(result.error.issues, raw)), ...findSameIds(raw)];
  if (!result.success || problems.length > 0) return { ok: false, problems };
  const map: MapFile = result.data;
  const tooLarge = findTooLarge(map);
  if (tooLarge.length > 0) return { ok: false, problems: tooLarge };
  return { ok: true, map, warnings: warningsOf(map, layMap(map)) };
}
