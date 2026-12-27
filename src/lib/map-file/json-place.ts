/** Each of these reads on from one place and never goes back, so a text of any kind takes time by its length only. */
const SPACE = /[ \t\n\r]*/y;
// oxlint-disable-next-line no-control-regex -- JSON allows none of them in a text, so they have to be named.
const PLAIN = /[^"\\\u0000-\u001F]*/y;
const ESCAPE = /\\(?:["\\/bfnrt]|u[\dA-Fa-f]{4})/y;
const NUMBER_OR_WORD = /(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?|true|false|null)(?![\w.])/y;

type Mark = '{' | '}' | '[' | ']' | ':' | ',';
type Wanted = 'value' | 'valueOrEnd' | 'key' | 'keyOrEnd' | 'colon' | 'comma' | 'nothing';

/** A list or an object that is not closed yet. Only an object has keys. */
interface Open {
  readonly mark: '{' | '[';
  readonly keys: Set<string>;
}

interface Token {
  /** Left out for a text, a number and a word. */
  readonly mark?: Mark;
  readonly isText: boolean;
  readonly end: number;
}

export interface RepeatedKey {
  readonly key: string;
  readonly line: number;
}

export interface JsonScan {
  /** Where the text stops being JSON, as an offset. Null when it does not, or only ends too early. */
  readonly brokenAt: number | null;
  /** Does it end where a value ends? */
  readonly isWhole: boolean;
  /** Keys that are in one object more than once. JSON.parse only keeps the last. */
  readonly repeated: readonly RepeatedKey[];
}

function isMark(character: string | undefined): character is Mark {
  return character !== undefined && '{}[]:,'.includes(character);
}

function endOf(pattern: RegExp, text: string, from: number): number | null {
  pattern.lastIndex = from;
  return pattern.test(text) ? pattern.lastIndex : null;
}

/** The offset after the closing quote of a text that begins here, or null when it is not a right one. */
function textEnd(text: string, from: number): number | null {
  let offset = from + 1;
  for (;;) {
    offset = endOf(PLAIN, text, offset) ?? offset;
    if (text[offset] === '"') return offset + 1;
    const end = endOf(ESCAPE, text, offset);
    if (end === null) return null;
    offset = end;
  }
}

function tokenAt(text: string, from: number): Token | null {
  const character = text[from];
  if (isMark(character)) return { mark: character, isText: false, end: from + 1 };
  const isText = character === '"';
  const end = isText ? textEnd(text, from) : endOf(NUMBER_OR_WORD, text, from);
  return end === null ? null : { isText, end };
}

function wantsKey(wanted: Wanted): boolean {
  return wanted === 'key' || wanted === 'keyOrEnd';
}

/** What may come after a token, or null when it does not belong there. */
function next(wanted: Wanted, { mark, isText }: Token, open: Open[]): Wanted | null {
  const after = (): Wanted => (open.length === 0 ? 'nothing' : 'comma');
  const wantsValue = wanted === 'value' || wanted === 'valueOrEnd';
  switch (mark) {
    case undefined:
      if (wantsKey(wanted)) return isText ? 'colon' : null;
      return wantsValue ? after() : null;
    case '{':
    case '[':
      if (!wantsValue) return null;
      open.push({ mark, keys: new Set() });
      return mark === '{' ? 'keyOrEnd' : 'valueOrEnd';
    case ':':
      return wanted === 'colon' ? 'value' : null;
    case ',':
      if (wanted !== 'comma') return null;
      return open.at(-1)?.mark === '{' ? 'key' : 'value';
    default: {
      const isEmpty = mark === '}' ? wanted === 'keyOrEnd' : wanted === 'valueOrEnd';
      if (!isEmpty && wanted !== 'comma') return null;
      return open.pop()?.mark === (mark === '}' ? '{' : '[') ? after() : null;
    }
  }
}

/** Finds what JSON.parse does not tell. Each browser says in its own words where a text is broken, and some do not say. */
export function scanJson(text: string): JsonScan {
  const open: Open[] = [];
  const repeated: RepeatedKey[] = [];
  let wanted: Wanted = 'value';
  let offset = 0;
  let line = 1;
  for (;;) {
    const start = endOf(SPACE, text, offset) ?? offset;
    // A text can not hold a line break, so all of them are between the tokens.
    for (let index = offset; index < start; index++) if (text[index] === '\n') line++;
    if (start >= text.length) return { brokenAt: null, isWhole: wanted === 'nothing', repeated };
    const token = tokenAt(text, start);
    const following: Wanted | null = token === null ? null : next(wanted, token, open);
    if (token === null || following === null) return { brokenAt: start, isWhole: false, repeated };
    if (wantsKey(wanted) && token.isText) {
      const written = text.slice(start, token.end);
      // Two ways to write a letter are still one key.
      const key = written.includes('\\') ? String(JSON.parse(written)) : written.slice(1, -1);
      const keys = open.at(-1)?.keys;
      if (keys?.has(key) === true) repeated.push({ key, line });
      keys?.add(key);
    }
    wanted = following;
    offset = token.end;
  }
}

/** Line and character, both from 1. */
export function placeOf(text: string, offset: number): { readonly line: number; readonly column: number } {
  const before = text.slice(0, offset);
  return { line: before.split('\n').length, column: offset - before.lastIndexOf('\n') };
}
