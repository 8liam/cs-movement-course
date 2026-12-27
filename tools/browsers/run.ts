import { runInThisContext } from 'node:vm';
import { chromium, firefox, webkit } from 'playwright-core';
import type { Browser, BrowserType } from 'playwright-core';
import { build } from 'vite';
import { z } from 'zod';
import { BROWSERS, BUNDLE_NAME, CHECK_TIMEOUT, ENTRY, LAUNCH_TIMEOUT, REFERENCE, SHOWN_LENGTH } from './browsers.config.ts';
import type { Outcome } from './browsers.types.ts';
import { newestCached } from './find-browser.ts';

/** Runs one line of script somewhere and gives back what comes out. */
type Evaluate = (script: string) => Promise<unknown>;

const TYPES = { chromium, firefox, webkit } as const satisfies Record<(typeof BROWSERS)[number], BrowserType>;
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

async function inNode(code: string): Promise<Outcome> {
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

async function inBrowser(where: (typeof BROWSERS)[number], code: string): Promise<Outcome> {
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

const code = await bundle();
const reference = await inNode(code);
if (!reference.ran) throw new Error(reference.reason);
const outcomes: Outcome[] = [];
for (const name of BROWSERS) outcomes.push(await inBrowser(name, code));

const ran = outcomes.filter((outcome) => outcome.ran);
let different = 0;
for (const [name, answer] of reference.answers) {
  const others = ran.filter(({ answers }) => answers.get(name) !== answer);
  const hasFailed = answer.startsWith('failed in ');
  if (others.length > 0 || hasFailed) different++;
  console.log(`${others.length > 0 || hasFailed ? 'DIFFERENT' : 'same     '}  ${name}  ${answer.slice(0, SHOWN_LENGTH)}`);
  for (const { where, answers } of others) console.log(`             ${where}: ${answers.get(name)?.slice(0, SHOWN_LENGTH) ?? 'no answer'}`);
}
console.log(`\nCompared with Node ${process.version}: ${ran.map(({ where }) => where).join(', ') || 'no browser'}.`);
for (const outcome of outcomes) if (!outcome.ran) console.log(`Not run: ${outcome.where}. ${outcome.reason}`);
if (different > 0) console.log(`${different} of ${reference.answers.size} checks are not the same everywhere.`);
if (different > 0 || ran.length === 0) process.exitCode = 1;
