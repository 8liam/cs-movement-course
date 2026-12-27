import { LIMITS } from './map-file.config';
import { KNOWN_KEYS } from './map-file.schema';
import { SUBJECTS } from './problems.config';
import { quoted, safeText } from './safe-text';

const LISTS = { parts: SUBJECTS.part, zones: SUBJECTS.zone, signs: SUBJECTS.sign } as const;
export type ListKey = keyof typeof LISTS;

export function isListKey(key: PropertyKey | undefined): key is ListKey {
  return key === 'parts' || key === 'zones' || key === 'signs';
}

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function capital(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function isKnownType(list: ListKey, type: unknown): type is string {
  return list !== 'signs' && typeof type === 'string' && Object.hasOwn(KNOWN_KEYS[list], type);
}

/** The words for a part, zone or sign: `Ramp "entry" (First bend)`, or `Part 3` when it has no id. */
export function subjectOf(list: ListKey, index: number, item: unknown): string {
  const { type, id, name } = isRecord(item) ? item : {};
  const kind = isKnownType(list, type) ? `${capital(type)}${list === 'zones' ? ' zone' : ''}` : LISTS[list];
  if (typeof id !== 'string' || id === '') return `${LISTS[list]} ${index + 1}`;
  return `${kind} ${quoted(id, LIMITS.id)}${typeof name === 'string' && name !== '' ? ` (${safeText(name, LIMITS.name)})` : ''}`;
}
