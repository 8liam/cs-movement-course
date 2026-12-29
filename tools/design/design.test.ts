import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHECKED_FILES, EXCEPTIONS } from './design.config';
import { findLoose } from './find-loose';

const read = (file: string): Promise<string> => readFile(resolve(import.meta.dirname, '../..', file), 'utf8');

describe('sizes and colours come from the tokens', () => {
  it.each(CHECKED_FILES)('in %s', async (file) => {
    const loose = findLoose(await read(file));
    expect(loose.map(({ line, property, value }) => `${file}:${line} ${property}: ${value}`)).toEqual([]);
  });

  it('has no exception that nobody needs', async () => {
    const found = (await Promise.all(CHECKED_FILES.map(read))).flatMap((css) => findLoose(css, []));
    for (const { property, value } of EXCEPTIONS) expect(found).toContainEqual(expect.objectContaining({ property, value }));
  });
});

describe('the check', () => {
  it.each([
    ['padding: 7px 12px'],
    ['padding-inline: 1em'],
    ['margin-top: -3px'],
    ['row-gap: .5rem'],
    ['border-radius: 9px'],
    ['border-top-left-radius: 5px'],
    ['font-size: 15px'],
    ['font: 500 17px/1.3 sans-serif'],
    ['box-shadow: 0 1px 3px var(--cs-line)'],
    ['gap: calc(var(--cs-space-1) + 1px)'],
    ['padding: var(--mine)'],
    ['color: #fff'],
    ['--mine: rgb(1 2 3 / 0.5)'],
    ['background: linear-gradient(white, var(--cs-line))'],
  ])('finds %s', (declaration) => {
    expect(findLoose(`a:hover {\n  ${declaration};\n}`)).toMatchObject([{ line: 2 }]);
    expect(findLoose(`a { b { width: 3px; ${declaration} } }`)).toHaveLength(1);
  });

  it('lets tokens, plain numbers and other properties be', () => {
    const css = `/* padding: 7px; #fff */
.white:hover, a:not(:first-child) {
  padding: 0 var(--cs-space-2) var(--cs-lift);
  margin: calc(-1 * var(--cs-space-4)) auto;
  font: 500 var(--cs-text) / 1.25 'Barlow Condensed', sans-serif;
  width: 102px;
  border: 1px solid var(--cs-line);
  white-space: nowrap;
}`;
    expect(findLoose(css)).toEqual([]);
  });
});
