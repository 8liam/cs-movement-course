/** Set.prototype has these too, but not in every browser and Node version that this package runs in. */
export function without<Value>(all: ReadonlySet<Value>, gone: ReadonlySet<Value>): Set<Value> {
  return new Set([...all].filter((value) => !gone.has(value)));
}

export function together<Value>(a: ReadonlySet<Value>, b: ReadonlySet<Value>): Set<Value> {
  return new Set([...a, ...b]);
}
