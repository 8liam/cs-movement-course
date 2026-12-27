import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CheckAnswer, CheckRequest, Checker } from '../check/check.types';
import { writeMap } from '../lib/map-file/write-map';
import { decodeReplay, encodeReplay, fromReplayFile } from '../lib/replay/replay-codec';
import { REPLAY_VERSION } from '../lib/replay/replay.config';
import { PHYSICS_VERSION } from '../lib/sandbox/sandbox.config';
import { makeTestFolder } from '../lib/testing/dev-project';
import type { TestFolder } from '../lib/testing/dev-project';
import { mapWith } from '../lib/testing/map-files';
import { readArguments } from './arguments';
import { runCheck } from './run-check';

const HASH = '0'.repeat(64);
const OPEN: CheckAnswer = { kind: 'open', hash: HASH, stuck: [{ stage: 0, from: [1, 2, 3.4], to: [5, 6, 7] }], seconds: 9 };

let folder: TestFolder;
let said: string[];
let asked: CheckRequest[];

beforeEach(async () => {
  folder = await makeTestFolder();
  said = [];
  asked = [];
  await rm(join(folder.root, 'maps'), { recursive: true, force: true });
  await mkdir(join(folder.root, 'maps'));
  for (const id of ['one', 'two']) await writeFile(join(folder.root, 'maps', `${id}.json`), writeMap(mapWith({ title: id })));
});
afterEach(() => folder.remove());

async function proven(): Promise<CheckAnswer> {
  const replay = await encodeReplay({
    header: { version: REPLAY_VERSION, map: 'my-map', hash: HASH, physics: PHYSICS_VERSION, tickRate: 64, unit: 0.022, ticks: 1 },
    keys: Uint16Array.of(0), yaw: Int32Array.of(0), pitch: Int32Array.of(0),
  });
  return { kind: 'proven', hash: HASH, proof: { replay, ticks: 640 }, measures: [{ stage: 0, hardness: 'easy', worked: 590, tries: 600 }] };
}

/** Runs the command with a check that gives this answer. */
async function run(args: readonly string[], answer: CheckAnswer = OPEN): Promise<number> {
  const wish = readArguments(['check', ...args]);
  if (wish.do !== 'check') throw new Error('That is no check.');
  const check: Checker = async (request, { onProgress } = {}) => {
    asked.push(request);
    if (answer.kind === 'proven') onProgress?.({ kind: 'proven', proof: answer.proof });
    return answer;
  };
  return runCheck(wish, { root: folder.root, say: (text) => said.push(text), check });
}

describe('runCheck', () => {
  it('checks all maps, or the one that is named', async () => {
    expect(await run([])).toBe(0);
    expect(asked.map(({ map }) => map.title)).toEqual(['one', 'two']);
    asked = [];
    expect(await run(['two', '--ticks', '128', '--threads', '3', '--hard'])).toBe(0);
    expect(asked).toMatchObject([{ map: { title: 'two' }, tickRate: 128, threads: 3, measures: true }]);
  });

  it('says that not found does not mean impossible', async () => {
    await run(['one']);
    expect(said.join('\n')).toMatch(/No run was found in 9\.0 s\.\n.*got no further than from 1, 2, 3 toward 5, 6, 7\.\n\nNot found does not mean impossible\./);
  });

  it('says what a found run proves, and writes it only when asked', async () => {
    expect(await run(['one'], await proven())).toBe(0);
    expect(said.join('\n')).toMatch(/Found a run of 10\.0/);
    expect(said.join('\n')).toContain('proves that a run within the limits of a hand exists');
    expect(said.join('\n')).toContain('easy. 590 of 600 tries');
    const before = await readdir(folder.root);
    await run(['one', '--save'], await proven());
    expect((await readdir(folder.root)).filter((name) => !before.includes(name))).toEqual(['one.replay.json']);
    const { header } = await decodeReplay(fromReplayFile(await readFile(join(folder.root, 'one.replay.json'), 'utf8')));
    expect(header.map).toBe('one');
  });

  it('fails for a map that can not be used, and still checks the others', async () => {
    await writeFile(join(folder.root, 'maps', 'one.json'), '{}');
    expect(await run([])).toBe(1);
    expect(asked).toHaveLength(1);
    expect(await run([], { kind: 'refused', message: 'No finish.' })).toBe(1);
    expect(said.join('\n')).toContain('No finish.');
    await expect(run(['three'])).rejects.toThrow('There is no map "three"');
    await rm(join(folder.root, 'maps'), { recursive: true });
    await expect(run([])).rejects.toThrow('There is no project here');
  });
});
