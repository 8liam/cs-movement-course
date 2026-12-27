import { KEY_ORDER, LIST_KEYS } from './map-file.config';
import type { MapFile } from './map-file.types';

const RANKS = new Map<string, number>(KEY_ORDER.map((key, index) => [key, index]));
const INDENT = '  ';

function rankOf(key: string): number {
  return RANKS.get(key) ?? KEY_ORDER.length;
}

function isList(key: string): boolean {
  return LIST_KEYS.some((name) => name === key);
}

function entriesOf(value: object): [key: string, value: unknown][] {
  return Object.entries(value)
    .filter(([, entry]) => entry !== undefined)
    .toSorted(([a], [b]) => rankOf(a) - rankOf(b));
}

/** One value on one line, with a space after every comma. */
function inline(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(inline).join(', ')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  return `{ ${entriesOf(value).map(([key, entry]) => `${JSON.stringify(key)}: ${inline(entry)}`).join(', ')} }`;
}

function list(items: readonly unknown[]): string {
  if (items.length === 0) return '[]';
  return `[\n${items.map((item) => `${INDENT.repeat(2)}${inline(item)}`).join(',\n')}\n${INDENT}]`;
}

/**
 * A map as the text of its file. The same map always gives the same text, with one part, zone or sign on
 * a line, so a change to one of them is a change to one line.
 */
export function writeMap(map: MapFile): string {
  const lines = entriesOf(map).map(
    ([key, value]) => `${INDENT}${JSON.stringify(key)}: ${isList(key) && Array.isArray(value) ? list(value) : inline(value)}`,
  );
  return `{\n${lines.join(',\n')}\n}\n`;
}
