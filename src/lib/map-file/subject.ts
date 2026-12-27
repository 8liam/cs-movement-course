import { SUBJECTS } from './problems.config';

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

/** The words for a part, zone or sign: `Ramp "entry" (First bend)`, or `Part 3` when it has no id. */
export function subjectOf(list: ListKey, index: number, item: unknown, isKnownType: (type: string) => boolean = () => true): string {
  const { type, id, name } = isRecord(item) ? item : {};
  const kind = typeof type === 'string' && isKnownType(type) ? `${capital(type)}${list === 'zones' ? ' zone' : ''}` : LISTS[list];
  if (typeof id !== 'string' || id === '') return `${LISTS[list]} ${index + 1}`;
  return `${kind} ${JSON.stringify(id)}${typeof name === 'string' && name !== '' ? ` (${name})` : ''}`;
}
