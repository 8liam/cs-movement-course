import { describe, expect, it } from 'vitest';
import { placeOf, scanJson } from './json-place';

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

describe('scanning JSON', () => {
  it.each([
    '{"a": [1, -0.5e+3, true, null, "x\\n\\u00e9\\\\"], "b": {}}', '[]', '3', '"a"', ' [ [ ], { } ] ', '[1,]', '{"a" 1}', '{"a":1,}', '[01]', '[1.]',
    '["\\x"]', '["\n"]', '[tru]', '[truex]', '{a:1}', '[1 2]', '1 2', '[}', '"\\u12"', '[-]', '{"a":1', '[', '"a',
  ])('agrees with JSON.parse about %j', (text) => {
    const { brokenAt, isWhole } = scanJson(text);
    expect(brokenAt === null && isWhole).toBe(isJson(text));
  });

  it('says where', () => {
    expect(scanJson('{\n  "a": 1,\n  b: 2 }').brokenAt).toBe(14);
    expect(placeOf('{\n  "a": 1,\n  b: 2 }', 14)).toEqual({ line: 3, column: 3 });
    expect(scanJson('{"a": 1')).toEqual({ brokenAt: null, isWhole: false, repeated: [] });
  });

  it('finds a key that is written twice in one object, and only there', () => {
    const text = '{\n"a": { "b": 1 },\n"b": [{ "b": 1 }, { "b": 2 }],\n"\\u0061": 3,\n"c": "a", "a": 4 }';
    expect(scanJson(text).repeated).toEqual([{ key: 'a', line: 4 }, { key: 'a', line: 5 }]);
  });
});

describe('a long text of any kind', () => {
  const LENGTH = 1_000_000;
  /** With a scanner that goes back over what it has read, the first of these takes longer than the universe is old. */
  it.each([
    ['a text that does not end', `"${'a'.repeat(LENGTH)}`],
    ['escapes', `"${'\\n'.repeat(LENGTH / 2)}`],
    ['digits', `${'1'.repeat(LENGTH)}x`],
    ['digits after the point', `1.${'1'.repeat(LENGTH)}x`],
    ['an exponent', `1e${'1'.repeat(LENGTH)}x`],
    ['spaces', ' '.repeat(LENGTH)],
    ['open lists', '['.repeat(LENGTH)],
    ['open objects', '{"a":'.repeat(LENGTH / 5)],
    ['line breaks', `[${'\n'.repeat(LENGTH)}x`],
  ])('is read once: %s', (_what, text) => {
    const start = performance.now();
    scanJson(text);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
