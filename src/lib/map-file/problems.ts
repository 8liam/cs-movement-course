import type { z } from 'zod';
import { LIMITS } from './map-file.config';
import { KNOWN_KEYS } from './map-file.schema';
import type { Problem } from './map-file.types';
import { ACROSS_NAMES, AXIS_NAMES, EXPECTED_TEXT, PROBLEM_TEXT, SHOWN_LENGTH, SHOWN_VALUES, SUBJECTS } from './problems.config';
import { quoted, safeText } from './safe-text';
import { isListKey, isRecord, subjectOf } from './subject';

type Issue = z.core.$ZodIssue;
type Path = readonly PropertyKey[];

function valueAt(raw: unknown, path: Path): unknown {
  let value = raw;
  for (const key of path) value = Array.isArray(value) ? value[Number(key)] : isRecord(value) ? value[String(key)] : undefined;
  return value;
}

/** `parts[3].min[0]` */
export function pathText(path: Path): string {
  return path.map((key, index) => (typeof key === 'number' ? `[${key}]` : `${index === 0 ? '' : '.'}${safeText(String(key), SHOWN_LENGTH)}`)).join('');
}

/** `min x`, `corner 3 y` or `hole max across`. */
function labelOf(path: Path): string {
  const axes = path.includes('hole') ? ACROSS_NAMES : AXIS_NAMES;
  const words = path.flatMap((key, index): string[] => {
    if (key === 'points') return path.length > index + 1 ? [] : ['points'];
    if (typeof key !== 'number') return [String(key)];
    return [path[index - 1] === 'points' ? `corner ${key + 1}` : (axes[key] ?? `${key + 1}`)];
  });
  return words.join(' ');
}

/** Never what is in a list or an object: a stranger decides how deep that goes. */
function shown(value: unknown): string {
  if (typeof value === 'string') return quoted(value, SHOWN_LENGTH);
  if (Array.isArray(value)) return SHOWN_VALUES.list(value.length);
  if (typeof value === 'object' && value !== null) return SHOWN_VALUES.object;
  return String(value);
}

function oneOf(values: readonly unknown[]): string {
  const words = values.map(String);
  const last = words.pop() ?? '';
  return words.length === 0 ? last : `${words.join(', ')} or ${last}`;
}

function isExpected(key: string): key is 'number' | 'int' | 'string' | 'boolean' | 'array' | 'tuple' | 'object' {
  return ['number', 'int', 'string', 'boolean', 'array', 'tuple', 'object'].includes(key);
}

/** What it should have been, for a value of the right kind that is too small or too large. */
function limitText(issue: Extract<Issue, { code: 'too_small' | 'too_big' }>, value: unknown): string {
  const isSmall = issue.code === 'too_small';
  const limit = Number(isSmall ? issue.minimum : issue.maximum);
  if (issue.origin === 'string') return isSmall ? EXPECTED_TEXT.notEmpty : EXPECTED_TEXT.letters(limit);
  if (Array.isArray(value)) {
    if (issue.inclusive === undefined || value.every((entry) => typeof entry === 'number')) return EXPECTED_TEXT.entries(limit);
    return isSmall ? EXPECTED_TEXT.leastEntries(limit) : EXPECTED_TEXT.mostEntries(limit);
  }
  if (!isSmall) return EXPECTED_TEXT.atMost(limit);
  return limit === LIMITS.leastSize && Number(value) <= 0 ? EXPECTED_TEXT.positive : EXPECTED_TEXT.atLeast(limit);
}

/** What belongs in this place. */
function expectedOf(issue: Issue, value: unknown, list: PropertyKey | undefined): string | null {
  switch (issue.code) {
    case 'invalid_type':
      return isExpected(issue.expected) ? EXPECTED_TEXT[issue.expected] : null;
    case 'too_small':
    case 'too_big':
      return limitText(issue, value);
    case 'invalid_format':
      return EXPECTED_TEXT.id;
    case 'invalid_value':
      return oneOf(issue.values);
    case 'invalid_union':
      return oneOf(Object.keys(list === 'zones' ? KNOWN_KEYS.zones : KNOWN_KEYS.parts));
    default:
      return null;
  }
}

/** The keys that may be written where someone wrote another. */
function knownKeys(raw: unknown, path: Path): readonly string[] {
  const last = path.at(-1);
  if (last === undefined) return KNOWN_KEYS.map;
  if (last === 'spawn' || last === 'movement' || last === 'hole') return KNOWN_KEYS[last];
  if (path[0] === 'signs') return KNOWN_KEYS.signs;
  const type = valueAt(raw, [...path, 'type']);
  return typeof type === 'string' ? ((path[0] === 'zones' ? KNOWN_KEYS.zones : KNOWN_KEYS.parts)[type] ?? []) : [];
}

/** A union gives the complaints of each of its options. Those about the kind of value that is there are the ones that help. */
function unfold(issue: Issue, raw: unknown): Issue[] {
  if (issue.code !== 'invalid_union' || issue.path.at(-1) !== 'movement') return [issue];
  const value = valueAt(raw, issue.path);
  if (!isRecord(value)) return [issue];
  return (issue.errors.at(-1) ?? []).map((inner) => ({ ...inner, path: [...issue.path, ...inner.path] }));
}

/** Puts words in front of a message and says which thing it is about. */
export function problemAt(raw: unknown, path: Path, toText: (label: string) => string): Problem {
  const [list, index, ...rest] = path;
  if (!isListKey(list) || typeof index !== 'number') {
    return { path: pathText(path), message: `${SUBJECTS.map}: ${toText(labelOf(path))}` };
  }
  const item = valueAt(raw, [list, index]);
  const subject = subjectOf(list, index, item);
  const id = isRecord(item) ? item['id'] : undefined;
  return {
    ...(typeof id === 'string' && id !== '' && safeText(id, LIMITS.id) === id ? { partId: id } : {}),
    path: pathText(path),
    message: `${subject}: ${toText(labelOf(rest))}`,
  };
}

function toProblems(issue: Issue, raw: unknown): Problem[] {
  const { path } = issue;
  const value = valueAt(raw, path);
  const say = (text: string): Problem => problemAt(raw, path, (label) => (label === '' ? `it ${text}` : `${label} ${text}`));
  if (issue.code === 'custom') return [problemAt(raw, path, () => issue.message)];
  if (issue.code === 'unrecognized_keys') {
    const known = knownKeys(raw, path);
    return issue.keys.map((key) => problemAt(raw, [...path, key], () => PROBLEM_TEXT.unknownKey(quoted(key, SHOWN_LENGTH), known)));
  }
  // An empty id is told once.
  if (issue.code === 'invalid_format' && value === '') return [];
  const isMovement = path.at(-1) === 'movement' && issue.code === 'invalid_union';
  const expected = isMovement ? EXPECTED_TEXT.movement : expectedOf(issue, value, path[0]);
  if (expected === null) return [say(PROBLEM_TEXT.unknown)];
  return [say(value === undefined ? PROBLEM_TEXT.missing(expected) : PROBLEM_TEXT.wrong(expected, shown(value)))];
}

/** What the schema found, in plain words. */
export function problemsOf(issues: readonly Issue[], raw: unknown): Problem[] {
  return issues.flatMap((issue) => unfold(issue, raw)).flatMap((issue) => toProblems(issue, raw));
}
