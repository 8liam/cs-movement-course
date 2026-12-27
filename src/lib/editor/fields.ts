import type { Problem } from '../map-file/map-file.types';
import { isRecord } from '../map-file/subject';
import { readPart, readSign, readSpawn, readZone } from './check';
import type { Reading } from './check';
import type { Thing } from './editor.types';
import { minus, plus } from './exact';
import { CORNER_NAMES, NAMING_FIELDS, PART_FIELDS, SIGN_FIELDS, SPAWN_FIELDS, ZONE_FIELDS } from './fields.config';
import type { Field, FieldValue } from './fields.types';

/** `max` without `min`. */
const SIZE = 'size';
/** `min`, and `max` goes along. */
const PLACE = 'place';

function ownFields(thing: Thing): readonly Field[] {
  switch (thing.kind) {
    case 'part': {
      const { item } = thing;
      const fields: readonly Field[] = PART_FIELDS[item.type];
      if (item.type !== 'hull') return fields;
      const corners = item.points.map((_, index): Field => ({
        type: 'numbers', path: `points.${index}`, label: `Corner ${index + 1}`, names: CORNER_NAMES,
      }));
      return [...corners, ...fields];
    }
    case 'zone':
      return ZONE_FIELDS[thing.item.type];
    case 'sign':
      return SIGN_FIELDS;
    default:
      return SPAWN_FIELDS;
  }
}

/** Every number and choice of these things. For several it is what all of them have. */
export function fieldsOf(things: readonly Thing[]): readonly Field[] {
  const [first, ...others] = things;
  if (first === undefined) return [];
  const own = [...(first.kind === 'spawn' ? [] : NAMING_FIELDS), ...ownFields(first)];
  if (others.length === 0) return own;
  const rest = others.map((thing) => new Set(ownFields(thing).map(({ path, label, type }) => `${path} ${label} ${type}`)));
  return own.filter(({ path, label, type }) => rest.every((known) => known.has(`${path} ${label} ${type}`)));
}

function valueAt(value: unknown, path: readonly string[]): unknown {
  let found = value;
  for (const key of path) found = Array.isArray(found) ? found[Number(key)] : isRecord(found) ? found[key] : undefined;
  return found;
}

function asValue(value: unknown): FieldValue {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : undefined;
}

/** What stands in a field, like `min.0`. `size.0` and `place.0` are worked out. */
export function readField({ item }: Thing, path: string): FieldValue {
  const keys = path.split('.');
  // A sign has a size of its own in the file.
  if (keys[0] === SIZE && keys.length > 1) {
    const [low, high] = [valueAt(item, ['min', keys[1] ?? '']), valueAt(item, ['max', keys[1] ?? ''])];
    return typeof low === 'number' && typeof high === 'number' ? minus(high, low) : undefined;
  }
  return asValue(valueAt(item, keys[0] === PLACE ? ['min', ...keys.slice(1)] : keys));
}

/** The same in all of them, or null when they differ. */
export function sharedValue(things: readonly Thing[], path: string): FieldValue | null {
  const [first, ...others] = things;
  if (first === undefined) return undefined;
  const value = readField(first, path);
  return others.every((thing) => readField(thing, path) === value) ? value : null;
}

function put(value: unknown, [key, ...rest]: readonly string[], next: FieldValue): unknown {
  if (key === undefined) return next;
  if (Array.isArray(value)) return value.map((entry: unknown, index) => (index === Number(key) ? put(entry, rest, next) : entry));
  const record = isRecord(value) ? value : {};
  const changed = put(record[key], rest, next);
  if (changed !== undefined) return { ...record, [key]: changed };
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

function reading<Value>(result: Reading<Value>, toThing: (value: Value) => Thing): Reading<Thing> {
  return result.ok ? { ok: true, value: toThing(result.value) } : result;
}

/**
 * The thing with one field changed. `undefined` takes the key out of the file. What was typed is kept to
 * the last digit. When it can not be, it says why.
 */
export function writeField(thing: Thing, path: string, value: FieldValue): Reading<Thing> {
  const keys = path.split('.');
  let raw: unknown;
  if (keys[0] === SIZE && keys.length > 1) {
    const low = valueAt(thing.item, ['min', keys[1] ?? '']);
    raw = put(thing.item, ['max', keys[1] ?? ''], typeof low === 'number' && typeof value === 'number' ? plus(low, value) : undefined);
  } else if (keys[0] === PLACE) {
    const axis = keys[1] ?? '';
    const [low, high] = [valueAt(thing.item, ['min', axis]), valueAt(thing.item, ['max', axis])];
    const isNumber = typeof low === 'number' && typeof high === 'number' && typeof value === 'number';
    raw = put(put(thing.item, ['min', axis], value), ['max', axis], isNumber ? plus(high, minus(value, low)) : undefined);
  } else {
    raw = put(thing.item, keys, value);
  }
  switch (thing.kind) {
    case 'part':
      return reading(readPart(raw), (item) => ({ kind: 'part', item }));
    case 'zone':
      return reading(readZone(raw), (item) => ({ kind: 'zone', item }));
    case 'sign':
      return reading(readSign(raw), (item) => ({ kind: 'sign', item }));
    default:
      return reading(readSpawn(raw), (item) => ({ ...thing, item }));
  }
}

export function firstMessage(problems: readonly Problem[]): string {
  return problems[0]?.message ?? '';
}

const SUM = /^[\d\s.+\-*/()]+$/;

/**
 * What someone typed into a field for a number: `128`, `-0.5` or a sum like `256 + 16`. Null when it is
 * nothing of these. A comma counts as a point.
 */
export function readNumber(text: string): number | null {
  const clean = text.trim().replaceAll(',', '.');
  if (clean === '') return null;
  const plain = Number(clean);
  if (Number.isFinite(plain)) return plain + 0;
  if (!SUM.test(clean)) return null;
  const words = clean.match(/\d+\.?\d*|\.\d+|[+\-*/()]/g) ?? [];
  let at = 0;
  const value = (): number => {
    const word = words[at++];
    if (word === '-') return -value();
    if (word === '+') return value();
    if (word !== '(') return Number(word ?? NaN);
    const inner = sum();
    return words[at++] === ')' ? inner : NaN;
  };
  const product = (): number => {
    let total = value();
    while (words[at] === '*' || words[at] === '/') total = words[at++] === '*' ? total * value() : total / value();
    return total;
  };
  const sum = (): number => {
    let total = product();
    while (words[at] === '+' || words[at] === '-') total = words[at++] === '+' ? plus(total, product()) : minus(total, product());
    return total;
  };
  const total = sum();
  return at === words.length && Number.isFinite(total) ? total + 0 : null;
}
