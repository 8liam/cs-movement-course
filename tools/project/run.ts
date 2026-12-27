/**
 * Packs the package, makes projects from the packed file in an empty folder, and uses them as their owner would:
 * install, build, preview, edit. Nothing in it reads this repository after packing.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';
import { launch } from '../browsers/launch.ts';
import { ADDRESS, BOARD_ADDRESSES, BROWSER_ARGS, CHECKED_MAPS, CHECK_PATIENCE, CHECK_THREADS, COMMAND_TIMEOUT, COPY_ID, EDITING_TRACES, EDITOR_IMPORT, FIRST_PORT, MANAGERS, NEEDED_MANAGER, PAGE_SCRIPT, PAGE_TIMEOUT, PORTS_EACH } from './project.config.ts';

type Manager = (typeof MANAGERS)[number];

const startedAt = performance.now();
const FIXTURES = resolve(import.meta.dirname, '../../fixtures/maps');
const isWindows = process.platform === 'win32';

function done(what: string): void {
  console.log(`ok  ${((performance.now() - startedAt) / 1000).toFixed(1).padStart(5)} s  ${what}`);
}

interface Ran {
  readonly code: number | null;
  readonly output: string;
}

function run(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv = {}): Promise<Ran> {
  return new Promise((settle, reject) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, shell: isWindows, timeout: COMMAND_TIMEOUT, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
    child.once('error', reject);
    child.once('close', (code) => settle({ code, output: stripVTControlCharacters(output) }));
  });
}

async function must(command: string, args: readonly string[], cwd: string, env?: NodeJS.ProcessEnv): Promise<string> {
  const { code, output } = await run(command, args, cwd, env);
  assert.equal(code, 0, `${command} ${args.join(' ')} ended with ${code}:\n${output}`);
  return output;
}

const running = new Set<ChildProcess>();

/** Starts the command of a project and waits for the address it prints. */
async function serve(project: string, task: 'dev' | 'preview', port: number): Promise<{ readonly url: string; readonly stop: () => Promise<void> }> {
  const cli = join(project, 'node_modules', 'cs-movement-course', 'dist', 'cli.js');
  const child = spawn(process.execPath, [cli, task, '--port', String(port)], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
  running.add(child);
  const ended = new Promise<void>((settle) => child.once('close', () => settle()));
  let output = '';
  const url = await new Promise<string>((settle, reject) => {
    const timer = globalThis.setTimeout(() => reject(new Error(`${task} printed no address:\n${output}`)), PAGE_TIMEOUT);
    const read = (chunk: Buffer): void => {
      output += stripVTControlCharacters(chunk.toString('utf8'));
      const [address] = ADDRESS.exec(output) ?? [];
      if (address === undefined) return;
      clearTimeout(timer);
      settle(address);
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.once('close', (code) => reject(new Error(`${task} ended with ${code}:\n${output}`)));
  });
  return {
    url,
    stop: async () => {
      child.kill();
      await ended;
      running.delete(child);
    },
  };
}

/** Opens a page and keeps everything that goes wrong on it. */
async function open(browser: Browser, url: string): Promise<{ readonly page: Page; readonly errors: readonly string[] }> {
  const page = await browser.newPage();
  page.setDefaultTimeout(PAGE_TIMEOUT);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // A site asks GitHub for its leaderboard. What GitHub says today is nothing to test here.
  await page.route(BOARD_ADDRESSES, (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await page.goto(url);
  return { page, errors };
}

async function checkBuild(project: string): Promise<void> {
  const files = await readdir(join(project, 'dist'), { recursive: true });
  const scripts = files.filter((name) => /\.(?:js|css|html)$/.test(name));
  const text = (await Promise.all(scripts.map((name) => readFile(join(project, 'dist', name), 'utf8')))).join('\n');
  const packed = join(project, 'node_modules', 'cs-movement-course', 'dist');
  const own = (await Promise.all((await readdir(packed)).filter((name) => name.endsWith('.js')).map((name) => readFile(join(packed, name), 'utf8')))).join('\n');
  for (const trace of EDITING_TRACES) {
    // Or else the search below would find nothing because it looks for the wrong thing.
    assert.ok(own.includes(trace), `The package has no "${trace}" any more, so this check looks for nothing.`);
    assert.ok(!text.includes(trace), `The build has "${trace}" in it.`);
  }
}

/** A finished site, with one map or with a hub. */
async function checkSite(browser: Browser, project: string, port: number, title: string, maps: number): Promise<void> {
  const server = await serve(project, 'preview', port);
  try {
    const { page, errors } = await open(browser, server.url);
    await page.locator('.cs-movement-course h1', { hasText: title }).waitFor();
    assert.equal(await page.title(), title);
    assert.equal(await page.locator('.cs-movement-course .rooms .cell').count(), maps > 1 ? maps : 0);
    assert.equal(await page.locator('.cs-movement-workshop').count(), 0);
    // A hub has no board of its own.
    if (maps === 1) await page.locator('.cs-movement-course .board', { hasText: 'The leaderboard can not be read.' }).waitFor();
    const answer = await fetch(`${server.url}/__cs-movement-course/maps`, { method: 'POST', body: '{"do":"list"}' });
    assert.ok(!answer.ok, 'The finished site answers at the address for saving.');
    assert.deepEqual(errors, []);
    await page.close();
  } finally {
    await server.stop();
  }
}

/** Runs in the page, so it uses the client that the editor gets. */
const SAVE_SCRIPT = `(async () => {
  const { store } = window.workshop;
  const [first] = (await store.list()).value;
  const { text, revision } = (await store.load(first.id)).value;
  const saved = await store.save(first.id, text.replace(/"title": "[^"]*"/, '"title": "Saved in the browser"'), revision);
  const stale = await store.save(first.id, text, revision);
  const bad = await store.save('bad', '{}', null);
  const out = await store.save('../out', text, null);
  return [saved.ok, stale.reason, bad.reason, out.reason].join(' ');
})()`;

async function checkEditing(browser: Browser, project: string, port: number, id: string): Promise<void> {
  const file = join(project, 'maps', `${id}.json`);
  const server = await serve(project, 'dev', port);
  try {
    const { page, errors } = await open(browser, server.url);
    await page.waitForFunction('window.workshop !== undefined');
    await page.getByRole('option', { name: 'Spawn' }).click();
    await page.getByLabel('Place, X').fill('8');
    await page.keyboard.press('Enter');
    await page.locator('.ed-save[data-state="saved"]').waitFor();
    assert.match(await readFile(file, 'utf8'), /"spawn": \{ "at": \[8, /);

    assert.equal(await page.evaluate(SAVE_SCRIPT), 'true changed refused refused');
    assert.match(await readFile(file, 'utf8'), /"title": "Saved in the browser"/);
    assert.deepEqual((await readdir(join(project, 'maps'))).filter((name) => name.endsWith('.tmp')), []);

    const good = await readFile(file, 'utf8');
    await writeFile(file, good.replace('"type": "block"', '"type": "blok"'));
    const problems = page.locator('.cs-movement-workshop section');
    await problems.getByText('blok').waitFor();
    assert.match((await problems.textContent()) ?? '', new RegExp(`maps/${id}\\.json`));
    await writeFile(file, good);
    await problems.waitFor({ state: 'hidden' });

    await page.keyboard.press('F2');
    await page.waitForURL(new RegExp(`\\?play#${id}$`));
    await page.locator('.cs-movement-course h1').waitFor();
    await page.locator('.cs-movement-course .board', { hasText: 'The leaderboard can not be read.' }).waitFor();
    await page.keyboard.press('F2');
    await page.getByRole('button', { name: 'Maps', exact: true }).click();
    await page.getByRole('button', { name: /^Copy / }).click();
    await page.waitForURL(new RegExp(`#${COPY_ID}$`));
    await page.keyboard.press('F2');
    await page.waitForURL(new RegExp(`\\?play#${COPY_ID}$`));
    await page.keyboard.press('F2');
    await page.waitForURL(new RegExp(`/#${COPY_ID}$`));
    await page.getByRole('button', { name: 'Maps', exact: true }).click();
    await page.getByRole('button', { name: /^Delete .* copy$/ }).click();
    await page.getByRole('button', { name: 'Delete it' }).click();
    await page.waitForURL(new RegExp(`#${id}$`));
    assert.deepEqual((await readdir(join(project, 'maps'))).toSorted(), ['.trash', `${id}.json`]);
    assert.equal((await readdir(join(project, 'maps', '.trash'))).length, 1);
    // What the browser says about the answers that were refused on purpose.
    assert.deepEqual(errors.filter((text) => !/status of (?:409|422)/.test(text)), []);
    await page.close();
  } finally {
    await server.stop();
  }
}

/** The command, on maps of three kinds. */
async function checkCommand(project: string, cwd: string): Promise<void> {
  await mkdir(cwd);
  await cp(FIXTURES, join(cwd, 'maps'), { recursive: true, filter: (path) => !path.endsWith('.json') || CHECKED_MAPS.some((id) => path.endsWith(`${sep}${id}.json`)) });
  const cli = join(project, 'node_modules', 'cs-movement-course', 'dist', 'cli.js');
  const output = await must(process.execPath, [cli, 'check', '--threads', CHECK_THREADS, '--patience', CHECK_PATIENCE, '--save'], cwd);
  assert.equal(output.match(/Found a run of/g)?.length, CHECKED_MAPS.length, output);
  assert.match(output, /proves that a run within the limits of a hand exists/);
  assert.deepEqual((await readdir(cwd)).toSorted(), ['maps', ...CHECKED_MAPS.map((id) => `${id}.replay.json`)].toSorted());
}

/** The same in workers of the page that the editor is on. */
async function checkInPage(browser: Browser, project: string, port: number): Promise<void> {
  const server = await serve(project, 'dev', port);
  try {
    const { page, errors } = await open(browser, server.url);
    await page.waitForFunction('window.workshop !== undefined');
    let loads = 0;
    page.on('load', () => loads++);
    const workers = new Set<string>();
    page.on('worker', (worker) => workers.add(worker.url()));
    const module = EDITOR_IMPORT.exec(await (await page.request.get(`${server.url}${PAGE_SCRIPT}`)).text())?.[1] ?? null;
    assert.ok(module !== null, 'The page does not import the editor.');
    for (const id of CHECKED_MAPS) {
      const map = await readFile(join(FIXTURES, `${id}.json`), 'utf8');
      const answer: unknown = await page.evaluate(`(async () => {
        const { createBrowserChecker } = await import(${JSON.stringify(module)});
        const { kind, proof } = await createBrowserChecker()({ map: ${map}, tickRate: 64, seed: 1, patience: ${CHECK_PATIENCE}, measures: false, threads: ${CHECK_THREADS} });
        return kind + ' ' + (proof?.ticks > 0);
      })()`);
      assert.equal(answer, 'proven true', id);
    }
    assert.ok(workers.size > 0, 'No worker was started.');
    const stopped: unknown = await page.evaluate(`(async () => {
      const { createBrowserChecker } = await import(${JSON.stringify(module)});
      const stop = new AbortController();
      const map = ${await readFile(join(FIXTURES, 'kz-hard.json'), 'utf8')};
      return createBrowserChecker()({ map, tickRate: 64, seed: 1, patience: ${CHECK_PATIENCE}, measures: false, threads: ${CHECK_THREADS} }, { signal: stop.signal, onProgress: () => stop.abort() })
        .then(({ kind }) => kind, ({ name }) => name);
    })()`);
    assert.equal(stopped, 'AbortError');
    // The browser tells the script about their end a little later.
    for (const until = performance.now() + PAGE_TIMEOUT; page.workers().length > 0 && performance.now() < until; ) await setTimeout(50);
    assert.equal(page.workers().length, 0, 'A worker is still there.');
    // Vite loads a page again when it finds a package too late.
    assert.equal(loads, 0, 'The page was loaded again.');
    assert.deepEqual(errors, []);
    await page.close();
  } finally {
    await server.stop();
  }
}

async function makeProject(manager: Manager, tarball: string, cwd: string, name: string, more: readonly string[]): Promise<string> {
  const start = manager === 'npm' ? ['exec', '--yes', `--package=${tarball}`, '--', 'cs-movement-course'] : [`--package=${tarball}`, 'dlx', 'cs-movement-course'];
  const output = await must(manager, [...start, name, ...more], cwd, { CS_MOVEMENT_COURSE_PACKAGE: tarball });
  assert.match(output, new RegExp(`cd ${name}\\n`));
  return join(cwd, name);
}

async function checkManager(manager: Manager, tarball: string, base: string, browser: Browser, firstPort: number): Promise<void> {
  const cwd = join(base, manager);
  await mkdir(cwd);
  const project = await makeProject(manager, tarball, cwd, 'my-map', ['--mode', 'bhop', '--yes']);
  done(`${manager}: made and installed a project`);
  await must(manager, ['run', 'build'], project);
  await checkBuild(project);
  await checkSite(browser, project, firstPort, 'My map', 1);
  done(`${manager}: built it, without the editor in it, and it opens`);
  await checkEditing(browser, project, firstPort + 1, 'my-map');
  done(`${manager}: edited it: saved, broke, repaired and played a map`);

  if (manager === NEEDED_MANAGER) {
    await checkCommand(project, join(cwd, 'checked'));
    done(`${manager}: the command proved ${CHECKED_MAPS.join(', ')}`);
  }
  await checkInPage(browser, project, firstPort + 3);
  done(`${manager}: workers of the page proved them too`);

  await cp(join(project, 'maps', 'my-map.json'), join(project, 'maps', 'second.json'));
  await must(manager, ['run', 'build'], project);
  await checkSite(browser, project, firstPort + 2, 'My map', 2);
  done(`${manager}: with a second map there is a hub`);

  const again = await run(process.execPath, [join(project, 'node_modules', 'cs-movement-course', 'dist', 'cli.js'), 'my-map', '--yes'], cwd);
  assert.equal(again.code, 1);
  assert.match(again.output, /is not empty, so nothing was written/);
  assert.doesNotMatch(again.output, /\n\s+at /);
}

const base = await realpath(await mkdtemp(join(tmpdir(), 'course-project-')));
let browser: Browser | null = null;
try {
  await must('npm', ['pack', '--pack-destination', base], resolve(import.meta.dirname, '../..'));
  const tarball = join(base, (await readdir(base)).find((name) => name.endsWith('.tgz')) ?? '');
  done('packed');
  // Machines of a CI often have Chrome and no browser of Playwright.
  browser = await chromium.launch({ channel: 'chromium', args: BROWSER_ARGS }).catch(() => launch(chromium, BROWSER_ARGS)).catch(() => chromium.launch({ channel: 'chrome', args: BROWSER_ARGS }));
  const shared = browser;
  const managers = MANAGERS.filter((name) => name === NEEDED_MANAGER || spawnSync(name, ['--version'], { shell: isWindows }).status === 0);
  await Promise.all(managers.map((name, index) => checkManager(name, tarball, base, shared, FIRST_PORT + index * PORTS_EACH)));
  for (const name of MANAGERS) if (!managers.includes(name)) console.log(`Not run: ${name} is not installed.`);
} finally {
  await browser?.close();
  for (const child of running) child.kill();
  await rm(base, { recursive: true, force: true });
}
done('all of it');
