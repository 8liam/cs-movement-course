import { EXCEPTIONS, SIZED } from './design.config';
import type { Exception } from './design.config';

export interface Loose {
  readonly line: number;
  readonly property: string;
  readonly value: string;
}

/** A property with its value. A selector like `a:hover {` has no `;` or `}` after it. */
const DECLARATION = /(?:^|[{;])\s*(--[\w-]+|[a-z-]+)\s*:\s*([^{};]+?)\s*(?=[;}])/g;
const COMMENT = /\/\*[\s\S]*?\*\//g;
const LENGTH = /(?<![\w-])[-+]?(?:\d+\.?\d*|\.\d+)(?:px|r?em|pt|ch|v[wh]|dv[wh])\b/i;
const COLOUR = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|(?<![\w-])(?:white|black|gr[ae]y|silver|red|green|blue|yellow|orange|purple)(?![\w-])/i;
const VARIABLE = /var\(\s*(--[\w-]+)/g;
const TOKEN = '--cs-';

/** Another variable could hide a number, so only the tokens count. */
function isLooseSize(value: string): boolean {
  return LENGTH.test(value) || [...value.matchAll(VARIABLE)].some(([, name = '']) => !name.startsWith(TOKEN));
}

/** Sizes and colours in this CSS that are not tokens. */
export function findLoose(css: string, exceptions: readonly Exception[] = EXCEPTIONS): readonly Loose[] {
  // Without the comments, but with their lines, so that the numbers of the lines stay right.
  const text = css.replace(COMMENT, (comment) => comment.replace(/[^\n]/g, ' '));
  const loose: Loose[] = [];
  // The end of one is the beginning of the next, so it is looked at and not taken.
  for (const { index, 0: match, 1: property = '', 2: value = '' } of text.matchAll(DECLARATION)) {
    const isLoose = COLOUR.test(value.replace(VARIABLE, '')) || (SIZED.test(property) && isLooseSize(value));
    if (!isLoose || exceptions.some((one) => one.property === property && one.value === value)) continue;
    loose.push({ line: text.slice(0, index + match.indexOf(property)).split('\n').length, property, value });
  }
  return loose;
}
