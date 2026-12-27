/**
 * Moves the cursor, ends a line or turns the reading direction around: control characters, line and paragraph
 * separators, marks for direction, and halves of a character.
 */
const UNSAFE = /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}\p{Cs}\uFEFF]/gu;
const CUT_MARK = '...';
const HEX = 16;
const CODE_LENGTH = 4;

function escape(character: string): string {
  return `\\u${character.charCodeAt(0).toString(HEX).padStart(CODE_LENGTH, '0')}`;
}

function cut(text: string, most: number): string {
  return text.length > most ? `${text.slice(0, most)}${CUT_MARK}` : text;
}

/** Text out of a file, for a message that may end up in a terminal or the log of a workflow. */
export function safeText(text: string, most: number): string {
  return cut(text, most).replace(UNSAFE, escape);
}

/** The same in quotes. */
export function quoted(text: string, most: number): string {
  return JSON.stringify(cut(text, most)).replace(UNSAFE, escape);
}
