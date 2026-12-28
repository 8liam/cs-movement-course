import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readConfig } from '../lib/course-config/read-config';
import { LIMITS } from '../lib/map-file/map-file.config';
import { readMap } from '../lib/map-file/read-map';
import { MODES } from '../lib/room/room.config';
import { PHYSICS_VERSION } from '../lib/sandbox/sandbox.config';
import { makeTestFolder } from '../lib/testing/dev-project';
import type { TestFolder } from '../lib/testing/dev-project';
import type { Wish } from './arguments';
import { makeProject } from './make-project';
import { OWN } from './own-package';
import { managerOf } from './package-manager';
import { projectFiles } from './project-files';
import { openQuestions } from './questions';
import type { Questions } from './questions';

const WISH = { do: 'make', yes: true, install: false } as const satisfies Wish;

let folder: TestFolder;
let said: string[];

beforeEach(async () => {
  folder = await makeTestFolder();
  said = [];
});
afterEach(() => folder.remove());

function make(wish: Partial<Extract<Wish, { do: 'make' }>>, questions: Questions | null = null, agent?: string): Promise<number> {
  return makeProject({ ...WISH, ...wish }, { cwd: folder.outside, manager: managerOf(agent), questions, say: (text) => said.push(text) });
}

const read = (...names: string[]): Promise<string> => readFile(join(folder.outside, ...names), 'utf8');

describe('makeProject', () => {
  it.each(MODES)('makes a project whose first map is a good one: %s', async (mode) => {
    expect(await make({ folder: 'My Map', mode })).toBe(0);
    const reading = readMap(await read('my-map', 'maps', 'my-map.json'));
    expect(reading).toMatchObject({ ok: true, map: { title: 'My Map', mode } });
    expect(said.join('\n')).toMatch(/cd my-map\n {2}npm install\n {2}npm run dev/);
  });

  it('asks for exact versions, and for the physics this version was tested with', async () => {
    await make({ folder: 'a' });
    expect(JSON.parse(await read('a', 'package.json'))).toMatchObject({
      name: 'a',
      dependencies: { 'cs-movement-course': OWN.version, '@unsurf/cs-movement': PHYSICS_VERSION, vite: expect.any(String) },
    });
  });

  it('uses the words of the package manager it was started with', async () => {
    await make({ folder: 'a' }, null, 'pnpm/10.1.0 npm/? node/v24.1.0');
    expect(said.join('\n')).toContain('pnpm install\n  pnpm dev');
    expect(await read('a', 'README.md')).toContain('pnpm add --exact cs-movement-course@latest');
  });

  it('writes nothing into a folder with something in it', async () => {
    await mkdir(join(folder.outside, 'full'));
    await writeFile(join(folder.outside, 'full', 'mine.txt'), 'mine');
    await expect(make({ folder: 'full' })).rejects.toThrow('is not empty, so nothing was written');
    expect(await readdir(join(folder.outside, 'full'))).toEqual(['mine.txt']);
    await writeFile(join(folder.outside, 'file'), 'mine');
    await expect(make({ folder: 'file' })).rejects.toThrow('is a file');
  });

  it('refuses a place where Vite can not work', async () => {
    await expect(make({ folder: join('C# maps', 'mine') })).rejects.toThrow('has a # or a ? in it');
    expect(await readdir(folder.outside)).toEqual([]);
  });

  it('refuses a file, also one with a name that would be changed', async () => {
    await writeFile(join(folder.outside, 'Existing File'), 'mine');
    await expect(make({ folder: 'Existing File' })).rejects.toThrow('is a file');
    expect(await readdir(folder.outside)).toEqual(['Existing File']);
  });

  it.skipIf(process.platform === 'win32')('prints a way to the folder that a shell takes as it is', async () => {
    const name = "it's $(here) \"now\"";
    await mkdir(join(folder.outside, name));
    await make({ folder: name });
    const line = said.map((text) => text.trim()).find((text) => text.startsWith('cd '));
    const pwd = spawnSync('sh', ['-c', `${line ?? ''} && pwd`], { cwd: folder.outside, encoding: 'utf8' });
    expect(pwd.stdout.trim()).toBe(join(folder.outside, name));
  });

  it('takes an empty folder, also one with only the files of git', async () => {
    await mkdir(join(folder.outside, 'Empty_One', '.git'), { recursive: true });
    expect(await make({ folder: 'Empty_One' })).toBe(0);
    expect(await readdir(join(folder.outside, 'Empty_One', 'maps'))).toEqual(['empty-one.json']);
  });

  it('writes a title with quotes and marks so that it comes back the same', async () => {
    const title = 'A "b" \\ `c` ${d} \'e\'';
    const files = projectFiles({ slug: 'a', title, mode: 'kz', manager: managerOf(undefined), spec: '1.0.0' });
    // In a test there is no package to import from.
    await writeFile(join(folder.root, 'course.config.ts'), (files.get('course.config.ts') ?? '').replace(/^import.*$/m, 'const defineCourse = (config) => config;'));
    expect(await readConfig(folder.root)).toEqual({ config: { title, leaderboard: '8liam/cs-movement-maps' }, problems: [] });
  });
});

describe('the questions', () => {
  it('asks for a name and a mode, and asks again when it does not understand', async () => {
    const [input, output] = [new PassThrough(), new PassThrough()];
    let shown = '';
    const answers = ['x'.repeat(LIMITS.title + 1), 'Night Surf', 'fly', '2'];
    output.on('data', (chunk: Buffer) => {
      shown += chunk.toString('utf8');
      if (chunk.toString('utf8').endsWith(') ')) input.write(`${answers.shift() ?? ''}\n`);
    });
    expect(await make({ yes: false }, openQuestions(input, output))).toBe(0);
    expect(shown).toContain('That is too long');
    expect(shown).toContain('Type bhop, surf or kz');
    expect(readMap(await read('night-surf', 'maps', 'night-surf.json'))).toMatchObject({ ok: true, map: { title: 'Night Surf', mode: 'surf' } });
  });

  it('makes nothing when the person stops', async () => {
    const input = new PassThrough();
    const making = make({ yes: false }, openQuestions(input, new PassThrough()));
    input.end();
    await expect(making).rejects.toMatchObject({ exitCode: 130 });
    expect(await readdir(folder.outside)).toEqual([]);
  });
});
