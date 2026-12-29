import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { emptyMap } from '../lib/map-file/empty-map';
import { layMap } from '../lib/map-file/lay-map';
import type { MapFile } from '../lib/map-file/map-file.types';
import { mapHash } from '../lib/map-file/map-hash';
import { crc32, fromBase64Url, toBase64Url } from '../lib/replay/replay-bytes';
import { decodeReplay, encodeReplay } from '../lib/replay/replay-codec';
import type { Replay } from '../lib/replay/replay.types';
import { issueBody, makeRepository, runText } from '../lib/testing/board-repository';
import type { TestRepository } from '../lib/testing/board-repository';
import { answerFor } from './answers';
import { REFUSALS } from './board.config';
import type { Refusal } from './board.config';
import { BOARD_LIMITS, ISSUE_BODY_LIMIT } from './board-file.config';
import { readIssueEvent } from './issue-event';
import { judgeIssue } from './judge-issue';
import { readResult, resultText } from './result';
import type { RunResult } from './result';

const DAY = '2026-12-27';
const HOPS = emptyMap('bhop');
/** The same with its finish a unit further on. */
const LATER_HOPS: MapFile = {
  ...HOPS,
  zones: HOPS.zones.map((zone) => (zone.type === 'finish' ? { ...zone, max: [zone.max[0], zone.max[1], zone.max[2] - 1] } : zone)),
};
const JUMP = 16;
const NO_JUMP = 511 - JUMP;

let repository: TestRepository;
let good: string;

beforeAll(async () => {
  repository = await makeRepository({ 'mapper/hops': HOPS, 'mapper/steps': emptyMap('kz') });
  good = await runText(HOPS);
});
afterAll(() => repository.remove());

/** As the workflow does it: through the text of an event, and back out of the text of a result. */
async function judge(body: string | null, root = repository.root): Promise<RunResult> {
  const event = JSON.stringify({ action: 'opened', issue: { number: 7, title: '`id`', body, user: { id: 42, login: 'some-one', type: 'User' } } });
  const result = await judgeIssue(root, readIssueEvent(event), DAY);
  expect(readResult(resultText(result))).toEqual(result);
  return result;
}

async function changed(text: string, change: (replay: Replay) => Replay): Promise<string> {
  return encodeReplay(change(await decodeReplay(text)));
}

/** Packs bytes as `encodeReplay` does, but without a look at them. */
function pack(bytes: Uint8Array): string {
  const packed = deflateRawSync(bytes, { level: 9 });
  const whole = new Uint8Array(packed.length + 4);
  whole.set(packed);
  new DataView(whole.buffer).setUint32(packed.length, crc32(packed), true);
  return toBase64Url(whole);
}

function withHeaderText(text: string, change: (header: string) => string): string {
  const bytes = inflateRawSync(fromBase64Url(text).subarray(0, -4));
  // A header of more than 127 bytes has its length in two.
  const length = (bytes[0] ?? 0) - 128 + 128 * (bytes[1] ?? 0);
  const header = Buffer.from(change(bytes.subarray(2, 2 + length).toString('utf8')));
  return pack(Buffer.concat([Buffer.from([(header.length % 128) + 128, Math.floor(header.length / 128)]), header, bytes.subarray(2 + length)]));
}

describe('a run in an issue', () => {
  it('is refused when it was played at another tick rate than the map has', async () => {
    const other = await runText({ ...HOPS, tickRate: 64 });
    const text = await changed(other, (replay) => ({ ...replay, header: { ...replay.header, hash: mapHash(layMap(HOPS)) } }));
    expect(await judge(issueBody('mapper/hops', text))).toMatchObject({ kind: 'refused', reason: 'other-ticks' });
  });

  it('is taken, with the time that playing it gives', async () => {
    expect(await judge(issueBody('mapper/hops', good))).toMatchObject({
      kind: 'accepted',
      issue: 7,
      user: { id: 42, login: 'some-one' },
      run: { map: 'mapper/hops', tickRate: 128, ticks: 174, falls: 0, teleports: 0, data: good },
    });
  });

  it('is taken with other ends of lines, and without the lines around it', async () => {
    expect(await judge(issueBody('mapper/hops', good).replaceAll('\n', '\r\n'))).toMatchObject({ kind: 'accepted' });
    expect(await judge(`### Map\n\nmapper/hops\n\n### Run\n\n${good}\n`)).toMatchObject({ kind: 'accepted' });
  });

  it('keeps nothing of the person but the number and the name', async () => {
    const { user } = await judge(issueBody('mapper/hops', good));
    expect(Object.keys(user)).toEqual(['id', 'login']);
  });

  it('changes nothing in the repository', async () => {
    const before = await readdir(repository.root, { recursive: true });
    await judge(issueBody('mapper/hops', good));
    expect(await readdir(repository.root, { recursive: true })).toEqual(before);
  });
});

describe('a run that somebody changed', () => {
  const cases: readonly (readonly [string, Refusal, () => string | Promise<string>])[] = [
    ['fewer ticks in the header', 'broken', () => withHeaderText(good, (header) => header.replace(/"ticks":\d+/, '"ticks":100'))],
    ['a time in the header', 'broken', () => withHeaderText(good, (header) => header.replace('{', '{"time":1,'))],
    ['a position in the header', 'broken', () => withHeaderText(good, (header) => header.replace('{', '{"at":[0,0,-500],'))],
    ['a jump that is gone', 'no-finish', () => changed(good, (replay) => ({ ...replay, keys: replay.keys.map((held) => held & NO_JUMP) }))],
    ['the last tick cut off', 'no-finish', () => changed(good, ({ header, keys, yaw, pitch }) => ({ header: { ...header, ticks: header.ticks - 1 }, keys: keys.slice(0, -1), yaw: yaw.slice(0, -1), pitch: pitch.slice(0, -1) }))],
    ['a letter in the middle', 'broken', () => `${good.slice(0, 80)}${good[80] === 'A' ? 'B' : 'A'}${good.slice(81)}`],
    ['the end cut off', 'broken', () => good.slice(0, -10)],
    ['a checkpoint where there are none', 'no-checkpoints', () => changed(good, (replay) => ({ ...replay, keys: replay.keys.map((held, tick) => (tick === 3 ? held | 128 : held)) }))],
    ['other physics', 'other-physics', () => changed(good, (replay) => ({ ...replay, header: { ...replay.header, physics: '0.7.0' } }))],
    ['a newer format', 'newer-version', () => withHeaderText(good, (header) => header.replace('"version":1', '"version":2'))],
  ];

  it.each(cases)('is turned away: %s', async (_, reason, make) => {
    expect(await judge(issueBody('mapper/hops', await make()))).toEqual({ version: 1, kind: 'refused', issue: 7, user: { id: 42, login: 'some-one' }, reason });
  });

  it('is turned away for another map and for an old version of the map', async () => {
    expect(await judge(issueBody('mapper/steps', good))).toMatchObject({ reason: 'other-map' });
    expect(await judge(issueBody('mapper/hops', await runText(LATER_HOPS)))).toMatchObject({ reason: 'other-map' });
  });

  it('is turned away for a map without a clock', async () => {
    // Nobody can record a run there, so somebody wrote this one.
    const open: MapFile = { ...HOPS, zones: [] };
    const hash = mapHash(layMap(open));
    const other = await makeRepository({ 'mapper/open': open });
    const text = await changed(good, (replay) => ({ ...replay, header: { ...replay.header, hash } }));
    expect(await judge(issueBody('mapper/open', text), other.root)).toMatchObject({ reason: 'no-clock' });
    await other.remove();
  });
});

describe('text from a stranger', () => {
  const RUBBISH = 'x7_-'.repeat(ISSUE_BODY_LIMIT);
  const bodies: readonly (readonly [string, Refusal, () => string | null])[] = [
    ['nothing', 'no-form', () => null],
    ['an empty text', 'no-form', () => ''],
    ['a question', 'no-form', () => 'How do I play this?'],
    ['fields that were left empty', 'no-form', () => '### Map\n\n_No response_\n\n### Run\n\n_No response_'],
    ['a shell command as the map', 'no-map', () => issueBody('$(touch /tmp/x); `id` && rm -rf ~ #', good)],
    ['a workflow expression as the map', 'no-map', () => issueBody('${{ secrets.GITHUB_TOKEN }}', good)],
    ['a workflow expression as the run', 'no-form', () => issueBody('mapper/hops', '${{ github.token }}')],
    ['orders for the log', 'no-map', () => issueBody('::set-output name=a::b', good)],
    ['HTML as the map', 'no-map', () => issueBody('<img src=x onerror=alert(1)>', good)],
    ['a mention as the run', 'no-form', () => issueBody('mapper/hops', '@everyone [x](javascript:alert(1))')],
    ['a map without its owner', 'no-map', () => issueBody('hops', good)],
    ['the map of an owner who has none', 'no-map', () => issueBody('other/hops', good)],
    ['a way out of the folder', 'no-map', () => issueBody('../maps/hops', good)],
    ['a way out and in again', 'no-map', () => issueBody('mapper/../mapper/hops', good)],
    ['an owner that is a way out', 'no-map', () => issueBody('../hops', good)],
    ['an owner that is every object', 'no-map', () => issueBody('__proto__/hops', good)],
    ['a path of Windows', 'no-map', () => issueBody('mapper\\hops', good)],
    ['a whole path', 'no-map', () => issueBody('/etc/passwd', good)],
    ['a name with a zero in it', 'no-map', () => issueBody('mapper/hops\0', good)],
    ['a name with a mark that turns it around', 'no-map', () => issueBody('mapper/\u202Espoh', good)],
    ['a prototype key', 'no-map', () => issueBody('__proto__', good)],
    ['a key that every object has', 'no-map', () => issueBody('constructor/constructor', good)],
    ['the hub', 'no-map', () => issueBody('mapper/hub', good)],
    ['a map that is not there', 'no-map', () => issueBody('mapper/other-hops', good)],
    ['a name in capitals', 'no-map', () => issueBody('mapper/HOPS', good)],
    ['two maps', 'no-map', () => issueBody('mapper/hops\nmapper/steps', good)],
    ['control characters in the run', 'no-form', () => issueBody('mapper/hops', `${good}\u001b[2J`)],
    ['two runs', 'no-form', () => issueBody('mapper/hops', `${good}\n${good}`)],
    ['a run of rubbish, as long as an issue can be', 'no-form', () => RUBBISH.slice(0, ISSUE_BODY_LIMIT)],
    ['the form filled up with rubbish', 'broken', () => issueBody('mapper/hops', RUBBISH.slice(0, BOARD_LIMITS.run))],
    ['one letter more than a run may have', 'too-big', () => issueBody('mapper/hops', RUBBISH.slice(0, BOARD_LIMITS.run + 1))],
    ['more than an issue can have', 'too-big', () => RUBBISH.slice(0, ISSUE_BODY_LIMIT + 1)],
    ['only the start of a fence, over and over', 'no-form', () => issueBody('mapper/hops', '`'.repeat(BOARD_LIMITS.run))],
    ['only new lines', 'no-form', () => `### Map\n${'\n### Run'.repeat(8000)}`],
  ];

  it.each(bodies)('is turned away: %s', async (_, reason, make) => {
    const started = performance.now();
    expect(await judge(make())).toMatchObject({ kind: 'refused', reason });
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('stops unpacking a bomb', async () => {
    const bomb = pack(new Uint8Array(45_000_000));
    expect(bomb.length).toBeLessThan(BOARD_LIMITS.run);
    const started = performance.now();
    expect(await judge(issueBody('mapper/hops', bomb))).toMatchObject({ reason: 'too-big' });
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('never comes back in a result or an answer', async () => {
    const mark = 'zz-mark-zz';
    for (const body of [mark, issueBody(mark, good), issueBody('mapper/hops', mark)]) {
      const result = await judge(body);
      expect(resultText(result)).not.toContain(mark);
      expect(result.kind === 'refused' && answerFor(result.reason).text).not.toContain(mark);
    }
  });

  it('is no event with a login that is no login', () => {
    for (const login of ['a b', '$(id)', '../x', '', 'x'.repeat(100), '<b>', '__proto__']) {
      expect(() => readIssueEvent(JSON.stringify({ issue: { number: 1, body: '', user: { id: 1, login } } }))).toThrow(/login/);
    }
    for (const id of ['1', -1, 0, 1.5, null]) {
      expect(() => readIssueEvent(JSON.stringify({ issue: { number: 1, body: '', user: { id, login: 'a' } } }))).toThrow(/id/);
    }
  });
});

describe('the limit of ticks', () => {
  it('lets the longest run through in reasonable time, and it does not reach the finish', async () => {
    const ticks = BOARD_LIMITS.ticks;
    const text = await changed(good, ({ header }) => ({ header: { ...header, ticks }, keys: new Uint16Array(ticks).fill(1), yaw: new Int32Array(ticks).fill(7), pitch: new Int32Array(ticks) }));
    const started = performance.now();
    expect(await judge(issueBody('mapper/hops', text))).toMatchObject({ reason: 'no-finish' });
    expect(performance.now() - started).toBeLessThan(5000);
  });

  it('refuses one tick more', async () => {
    const text = withHeaderText(good, (header) => header.replace(/"ticks":\d+/, `"ticks":${BOARD_LIMITS.ticks + 1}`));
    expect(await judge(issueBody('mapper/hops', text))).toMatchObject({ reason: 'broken' });
  });
});

describe('the answers', () => {
  it('has a whole sentence for every reason, and leaves the issue open only when the check failed', () => {
    for (const [reason, text] of Object.entries(REFUSALS)) {
      expect(text, reason).toMatch(/^[A-Z][^]*\.$/);
      expect(text).not.toMatch(/[@<>#]/);
    }
    expect(answerFor('failed').state).toBe('open');
    expect(answerFor('slower').state).toBe('not_planned');
    expect(answerFor(null)).toMatchObject({ state: 'completed', text: expect.stringContaining('does not prove that a person') });
  });
});

it('writes the note into every board', async () => {
  for (const name of await readdir(join(repository.root, 'boards'))) {
    expect(await readFile(join(repository.root, 'boards', name), 'utf8')).toContain('does not prove that a person pressed them');
  }
});
