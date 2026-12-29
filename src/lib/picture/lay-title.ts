export interface TitleRules {
  /** From the largest to the smallest. */
  readonly sizes: readonly number[];
  /** From this size down it may take more lines. */
  readonly twoLines: number;
  readonly lines: number;
  readonly width: number;
}

export interface LaidTitle {
  readonly size: number;
  readonly lines: readonly string[];
}

const MORE = '...';
/** Breaks, and signs without a look that turn the way of the text around. */
const HIDDEN = /[\s\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]+/gu;

/** Whole letters, so that a sign of several parts is never cut in two. */
function lettersOf(text: string): readonly string[] {
  return [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].map(({ segment }) => segment);
}

/** Breaks at spaces, and in a word only when it is alone on its line and still too long. */
function linesOf(text: string, fits: (line: string) => boolean): readonly string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`;
    if (fits(longer)) {
      line = longer;
      continue;
    }
    if (line !== '') lines.push(line);
    line = '';
    for (const letter of lettersOf(word)) {
      if (line !== '' && !fits(line + letter)) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  return [...lines, line];
}

function shorten(line: string, fits: (line: string) => boolean): string {
  const letters = [...lettersOf(line)];
  while (letters.length > 0 && !fits(letters.join('').trimEnd() + MORE)) letters.pop();
  return letters.join('').trimEnd() + MORE;
}

/** The largest size at which a title fits, whatever somebody wrote. The end is cut off when no size is small enough. */
export function layTitle(title: string, { sizes, twoLines, lines: most, width }: TitleRules, measure: (text: string, size: number) => number): LaidTitle {
  const text = title.replaceAll(HIDDEN, ' ').trim();
  const smallest = sizes.at(-1) ?? 0;
  for (const size of sizes) {
    const fits = (line: string): boolean => measure(line, size) <= width;
    const lines = linesOf(text, fits);
    if (lines.length <= (size > twoLines ? 1 : most)) return { size, lines };
  }
  const fits = (line: string): boolean => measure(line, smallest) <= width;
  const lines = linesOf(text, fits).slice(0, most);
  return { size: smallest, lines: [...lines.slice(0, -1), shorten(lines.at(-1) ?? '', fits)] };
}
