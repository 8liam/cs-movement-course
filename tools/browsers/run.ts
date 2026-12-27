import { runInThisContext } from 'node:vm';
import { chromium, firefox, webkit } from 'playwright-core';
import type { Browser, BrowserType } from 'playwright-core';
import { build } from 'vite';
import { z } from 'zod';
import { BUNDLE_NAME, CHECK_TIMEOUT, ENTRY, LAUNCH_TIMEOUT, REFERENCE } from './browsers.config.ts';
import type { Answers, BrowserName, Outcome } from './browsers.types.ts';
import { newestCached } from './find-browser.ts';
import { reportOf } from './report.ts';
import { wantedBrowsers } from './wanted.ts';

/** Runs one line of script somewhere and gives back what comes out. */
type Evaluate = (script: string) => Promise<unknown>;

const TYPES = { chromium, firefox, webkit } as const satisfies Record<BrowserName, BrowserType>;
const answerSchema = z.string();
const namesSchema = z.array(z.string()).min(1);

async function bundle(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    build: { write: false, minify: false, target: 'es2023', lib: { entry: ENTRY, formats: ['iife'], name: BUNDLE_NAME } },
  });
  const [output] = Array.isArray(result) ? result : [result];
  if (output === undefined || !('output' in output)) throw new Error('Vite built nothing.');
  return output.output[0].code;
}

function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '';
}

async function inTime<Value>(work: Promise<Value>, what: string): Promise<Value> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} took more than ${CHECK_TIMEOUT / 1000} seconds.`)), CHECK_TIMEOUT);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** A check that throws has an answer too: what it threw. It is then not the same as elsewhere. */
async function answersOf(where: string, evaluate: Evaluate): Promise<ReadonlyMap<string, string>> {
  const answers = new Map<string, string>();
  for (const name of namesSchema.parse(await evaluate(`${BUNDLE_NAME}.names`))) {
    try {
      const answer = await inTime(evaluate(`${BUNDLE_NAME}.run(${JSON.stringify(name)})`), name);
      answers.set(name, answerSchema.parse(answer));
    } catch (error) {
      answers.set(name, `failed in ${where}: ${firstLine(error)}`);
    }
  }
  return answers;
}

async function inNode(code: string): Promise<Answers> {
  runInThisContext(code);
  return { where: REFERENCE, ran: true, answers: await answersOf(REFERENCE, async (script) => runInThisContext(script)) };
}

/** The one this version of Playwright wants, or else the newest one that is there. */
async function launch(type: BrowserType): Promise<Browser> {
  try {
    return await type.launch({ timeout: LAUNCH_TIMEOUT });
  } catch (error) {
    const executablePath = newestCached(type);
    if (executablePath === null) throw error;
    return type.launch({ timeout: LAUNCH_TIMEOUT, executablePath });
  }
}

async function inBrowser(where: BrowserName, code: string): Promise<Outcome> {
  let browser: Browser;
  try {
    browser = await launch(TYPES[where]);
  } catch (error) {
    return { where, ran: false, reason: firstLine(error) };
  }
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: code });
    return { where: `${where} ${browser.version()}`, ran: true, answers: await answersOf(where, (script) => page.evaluate(script)) };
  } finally {
    await browser.close();
  }
}

const wanted = wantedBrowsers(process.argv.slice(2));
const code = await bundle();
const reference = await inNode(code);
const outcomes: Outcome[] = [];
for (const name of wanted) outcomes.push(await inBrowser(name, code));
const { lines, isGood } = reportOf(reference, outcomes);
console.log(lines.join('\n'));
if (!isGood) process.exitCode = 1;
