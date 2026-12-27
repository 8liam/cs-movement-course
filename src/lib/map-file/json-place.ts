/** One token after another: a mark, a text, a number or a word. */
// oxlint-disable-next-line no-control-regex -- JSON allows none of them in a text, so they have to be named.
const TOKEN = /(?:([{}[\],:])|("(?:[^"\\\u0000-\u001F]+|\\(?:["\\/bfnrt]|u[\dA-Fa-f]{4}))*")|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?|true|false|null)(?![\w.]))/y;
const SPACE = /[ \t\n\r]*/y;

type Wanted = 'value' | 'valueOrEnd' | 'key' | 'keyOrEnd' | 'colon' | 'comma' | 'nothing';

/** What may come after a token, or null when it does not belong there. */
function next(wanted: Wanted, mark: string | undefined, isText: boolean, open: string[]): Wanted | null {
  const after = (): Wanted => (open.length === 0 ? 'nothing' : 'comma');
  const wantsValue = wanted === 'value' || wanted === 'valueOrEnd';
  const wantsKey = wanted === 'key' || wanted === 'keyOrEnd';
  switch (mark) {
    case undefined:
      if (wantsKey) return isText ? 'colon' : null;
      return wantsValue ? after() : null;
    case '{':
    case '[':
      if (!wantsValue) return null;
      open.push(mark);
      return mark === '{' ? 'keyOrEnd' : 'valueOrEnd';
    case ':':
      return wanted === 'colon' ? 'value' : null;
    case ',':
      if (wanted !== 'comma') return null;
      return open.at(-1) === '{' ? 'key' : 'value';
    default: {
      const isEmpty = mark === '}' ? wanted === 'keyOrEnd' : wanted === 'valueOrEnd';
      if (!isEmpty && wanted !== 'comma') return null;
      return open.pop() === (mark === '}' ? '{' : '[') ? after() : null;
    }
  }
}

/**
 * Where a text stops being JSON, as an offset. Each browser says it in its own words, and some do not say
 * where. Null when it only ends too early.
 */
export function brokenAt(text: string): number | null {
  const open: string[] = [];
  let wanted: Wanted = 'value';
  let offset = 0;
  for (;;) {
    SPACE.lastIndex = offset;
    SPACE.exec(text);
    const start = SPACE.lastIndex;
    TOKEN.lastIndex = start;
    const match = TOKEN.exec(text);
    if (match === null) return start >= text.length ? null : start;
    const following = next(wanted, match[1], match[2] !== undefined, open);
    if (following === null) return start;
    wanted = following;
    offset = TOKEN.lastIndex;
  }
}

/** Line and character, both from 1. */
export function placeOf(text: string, offset: number): { readonly line: number; readonly column: number } {
  const before = text.slice(0, offset);
  return { line: before.split('\n').length, column: offset - before.lastIndexOf('\n') };
}
