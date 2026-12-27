import { describe, expect, it } from 'vitest';
import { BROWSERS } from './browsers.config.ts';
import type { Answers } from './browsers.types.ts';
import { reportOf } from './report.ts';
import { wantedBrowsers } from './wanted.ts';

const answers = (where: string, answer: string): Answers => ({ where, ran: true, answers: new Map([['hash', answer]]) });
const NODE = answers('node', 'one');

describe('the browsers to run', () => {
  it('are all of them, or those that are named', () => {
    expect(wantedBrowsers([])).toEqual(BROWSERS);
    expect(wantedBrowsers(['--browsers', 'webkit,firefox'])).toEqual(['webkit', 'firefox']);
    expect(wantedBrowsers(['--browsers=chromium, chromium'])).toEqual(['chromium']);
  });

  it.each([['--browsers', 'chrome'], ['--browsers='], ['--browser', 'chromium'], ['chromium']])('are never guessed: %s %s', (...args) => {
    expect(() => wantedBrowsers(args.filter((arg) => arg !== undefined))).toThrow();
  });
});

describe('the report', () => {
  it('is good when all ran and say the same', () => {
    expect(reportOf(NODE, [answers('chromium 1', 'one'), answers('webkit 1', 'one')]).isGood).toBe(true);
  });

  it('is bad when one is missing, and names it', () => {
    const { lines, isGood } = reportOf(NODE, [answers('chromium 1', 'one'), { where: 'firefox', ran: false, reason: 'Not installed.' }]);
    expect(isGood).toBe(false);
    expect(lines).toContain('Not run: firefox. Not installed.');
  });

  it('is bad when one says something else, or a check fails everywhere', () => {
    expect(reportOf(NODE, [answers('chromium 1', 'two')]).isGood).toBe(false);
    expect(reportOf(answers('node', 'failed in node: no'), [answers('chromium 1', 'failed in node: no')]).isGood).toBe(false);
  });
});
