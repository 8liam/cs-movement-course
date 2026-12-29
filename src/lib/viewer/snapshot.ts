/** One object as it was: itself, and what was in it. */
type Kept =
  | { readonly kind: 'fields'; readonly target: object; readonly fields: ReadonlyMap<PropertyKey, unknown> }
  | { readonly kind: 'numbers'; readonly target: Float64Array; readonly numbers: Float64Array }
  | { readonly kind: 'map'; readonly target: Map<unknown, unknown>; readonly entries: readonly (readonly [unknown, unknown])[] }
  | { readonly kind: 'set'; readonly target: Set<unknown>; readonly items: readonly unknown[] };

function keep(target: object): Kept {
  if (target instanceof Float64Array) return { kind: 'numbers', target, numbers: target.slice() };
  // Any other one would come back wrong without a word.
  if (ArrayBuffer.isView(target)) throw new Error('A snapshot does not know this kind of numbers.');
  if (target instanceof Map) return { kind: 'map', target, entries: [...target] };
  if (target instanceof Set) return { kind: 'set', target, items: [...target] };
  return { kind: 'fields', target, fields: new Map(Reflect.ownKeys(target).map((key) => [key, Reflect.get(target, key)])) };
}

function insideOf(kept: Kept): Iterable<unknown> {
  if (kept.kind === 'fields') return kept.fields.values();
  if (kept.kind === 'map') return kept.entries.flat();
  return kept.kind === 'set' ? kept.items : [];
}

function putBack(kept: Kept): void {
  if (kept.kind === 'numbers') {
    kept.target.set(kept.numbers);
    return;
  }
  if (kept.kind === 'fields') {
    const { target, fields } = kept;
    for (const key of Reflect.ownKeys(target)) if (!fields.has(key)) Reflect.deleteProperty(target, key);
    for (const [key, value] of fields) if (Reflect.get(target, key) !== value) Reflect.set(target, key, value);
    return;
  }
  kept.target.clear();
  if (kept.kind === 'map') for (const [key, value] of kept.entries) kept.target.set(key, value);
  else for (const item of kept.items) kept.target.add(item);
}

/**
 * Everything that can be reached from an object, as it is now. `restore` writes it back into the same objects, so
 * whoever holds one of them holds the right one afterwards. It follows whatever is there and names nothing. So what
 * the simulation gets later, like the place of a platform, is in it too.
 */
export class Snapshot {
  private readonly kept: readonly Kept[];

  /** What is in `fixed` stays as it is and is not looked into. */
  constructor(root: object, fixed: ReadonlySet<unknown>) {
    const seen = new Set<object>([root]);
    const kept: Kept[] = [];
    // A set gives what is added while it is walked through.
    for (const target of seen) {
      const one = keep(target);
      kept.push(one);
      for (const value of insideOf(one)) {
        // Frozen things and functions never change.
        if (typeof value === 'object' && value !== null && !fixed.has(value) && !Object.isFrozen(value)) seen.add(value);
      }
    }
    this.kept = kept;
  }

  restore(): void {
    for (const one of this.kept) putBack(one);
  }

  /** How many objects it holds. */
  get size(): number {
    return this.kept.length;
  }
}
