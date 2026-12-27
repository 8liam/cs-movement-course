import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { MAX_TURN } from '../input/view-angles.config';
import { seededRandom } from '../testing/fuzz';
import { ALL_KEYS, REPLAY_LIMITS } from './replay.config';
import { crc32, toBase64Url, toZigzag, writeVarint } from './replay-bytes';
import { decodeReplay, encodeReplay, fromReplayFile, toReplayFile } from './replay-codec';
import { ReplayError } from './replay-error';
import type { ReplayHeader } from './replay-schema';
import type { Replay } from './replay.types';

const HEADER: ReplayHeader = {
  version: 1,
  map: 'sample',
  hash: '0123456789abcdef'.repeat(4),
  physics: '0.7.0',
  tickRate: 128,
  unit: 0.033,
  ticks: 4,
};
const ROUND_TRIPS = 3000;
const JUNK = 5000;
/** For the worst input. Clean errors in a few milliseconds, with room for a busy machine. */
const QUICK_MS = 1500;

/** Packs bytes the way `encodeReplay` does, whatever they are. */
function pack(bytes: readonly number[] | Uint8Array): string {
  const packed = deflateRawSync(Uint8Array.from(bytes));
  const whole = new Uint8Array(packed.length + 4);
  whole.set(packed);
  new DataView(whole.buffer).setUint32(packed.length, crc32(packed), true);
  return toBase64Url(whole);
}

function bytesOf(header: unknown, tracks: readonly number[]): number[] {
  const text = new TextEncoder().encode(typeof header === 'string' ? header : JSON.stringify(header));
  const bytes: number[] = [];
  writeVarint(bytes, text.length);
  return [...bytes, ...text, ...tracks];
}

/** Four ticks: keys 1 in all of them, one turn of 1 to the left, and a still pitch. */
const TRACKS = [4, 1, 0, 3, 0, 0, 0, 0, 0, 0] as const;

function randomReplay(random: () => number): Replay {
  const ticks = 1 + Math.floor(random() ** 3 * 300);
  const size = [1, 3, 60, 4000, MAX_TURN][Math.floor(random() * 5)] ?? 1;
  const turn = (): number => (random() < 0.4 ? 0 : Math.round((random() * 2 - 1) * size));
  let held = 0;
  const keys = Uint16Array.from({ length: ticks }, () => {
    if (random() < 0.2) held = Math.floor(random() * (ALL_KEYS + 1));
    return held;
  });
  const movement = { airAccelerate: random() * 200, autobhop: random() < 0.5, bhopSpeedClamp: true, prestrafe: 'kzt', stamina: false } as const;
  return {
    header: {
      ...HEADER,
      map: random() < 0.1 ? 'Karte \u{1f600} "ü"' : 'sample',
      tickRate: random() < 0.5 ? 64 : 128,
      // Big turns with a big unit would go past the limit of all turns.
      unit: size === MAX_TURN ? 1e-3 * random() + 1e-9 : random() * 0.99 + 1e-9,
      ticks,
      ...(random() < 0.3 ? { movement } : {}),
    },
    keys,
    yaw: Int32Array.from({ length: ticks }, turn),
    pitch: Int32Array.from({ length: ticks }, turn),
  };
}

async function problemOf(text: string): Promise<string> {
  try {
    await decodeReplay(text);
    return 'none';
  } catch (error) {
    // Anything else is a crash and not an answer.
    if (error instanceof ReplayError) return error.problem;
    throw error;
  }
}

describe('a round trip', () => {
  it('gives back exactly what went in', async () => {
    const random = seededRandom(1);
    for (let index = 0; index < ROUND_TRIPS; index++) {
      const replay = randomReplay(random);
      expect(await decodeReplay(await encodeReplay(replay))).toEqual(replay);
    }
  });

  it('holds at the limits', async () => {
    const { ticks } = REPLAY_LIMITS;
    const replay: Replay = {
      header: { ...HEADER, ticks, unit: 1e-6 },
      keys: new Uint16Array(ticks).fill(ALL_KEYS),
      yaw: new Int32Array(ticks).fill(MAX_TURN),
      pitch: new Int32Array(ticks).fill(-MAX_TURN),
    };
    expect(await decodeReplay(await encodeReplay(replay))).toEqual(replay);
  });

  it('refuses to write what it would not read', async () => {
    const one = { keys: Uint16Array.of(0), yaw: Int32Array.of(0), pitch: Int32Array.of(0) };
    const header = { ...HEADER, ticks: 1 };
    await expect(encodeReplay({ header: HEADER, ...one })).rejects.toThrow(ReplayError);
    await expect(encodeReplay({ header: { ...header, unit: Number.NaN }, ...one })).rejects.toThrow(ReplayError);
    await expect(encodeReplay({ header, ...one, keys: Uint16Array.of(512) })).rejects.toThrow(ReplayError);
    await expect(encodeReplay({ header, ...one, yaw: Int32Array.of(MAX_TURN + 1) })).rejects.toThrow(ReplayError);
  });

  it('says that a run is too long when its text would be', async () => {
    const random = seededRandom(3);
    const ticks = REPLAY_LIMITS.ticks;
    const noise = (): number => Math.round((random() - 0.5) * 60_000);
    const wild: Replay = {
      header: { ...HEADER, ticks, unit: 1e-4 },
      keys: new Uint16Array(ticks),
      yaw: Int32Array.from({ length: ticks }, noise),
      pitch: Int32Array.from({ length: ticks }, noise),
    };
    await expect(encodeReplay(wild)).rejects.toMatchObject({ problem: 'too-long' });
  });
});

describe('a file', () => {
  it('goes around the same text', () => {
    expect(fromReplayFile(toReplayFile('abc'))).toBe('abc');
  });

  it.each([
    ['nothing', '', 'broken'],
    ['no JSON', '{', 'broken'],
    ['another format', '{"format":"x","version":1,"data":""}', 'broken'],
    ['a key too many', '{"format":"cs-movement-course/replay","version":1,"data":"","ticks":3}', 'broken'],
    ['a newer version', '{"format":"cs-movement-course/replay","version":2,"runs":[]}', 'newer-version'],
    ['far too much', ' '.repeat(REPLAY_LIMITS.file + 1), 'too-big'],
  ])('is refused with %s', (_, text, problem) => {
    expect(() => fromReplayFile(text)).toThrow(expect.objectContaining({ problem }));
  });
});

describe('a replay from a stranger', () => {
  it('is read when it is right', async () => {
    const replay = await decodeReplay(pack(bytesOf(HEADER, TRACKS)));
    expect(replay.keys).toEqual(Uint16Array.of(1, 1, 1, 1));
    expect(replay.yaw).toEqual(Int32Array.of(0, 1, 0, 0));
  });

  const header = (change: object): number[] => bytesOf({ ...HEADER, ...change }, TRACKS);
  const track = (...bytes: number[]): number[] => bytesOf(HEADER, bytes);
  const bigTurn: number[] = [];
  writeVarint(bigTurn, toZigzag(MAX_TURN + 1) + 1);

  it.each([
    ['no bytes', []],
    ['a header that ends too soon', [200, 1, 1, 2, 3]],
    ['a header length out of range', [255, 255, 255, 127, 1]],
    ['no JSON in the header', bytesOf('{"version":1', TRACKS)],
    ['a header that is no text', [3, 255, 254, 253, ...TRACKS]],
    ['a list for a header', bytesOf([], TRACKS)],
    ['NaN for a unit', bytesOf(JSON.stringify({ ...HEADER }).replace('0.033', 'NaN'), TRACKS)],
    ['null for a unit', header({ unit: null })],
    ['an endless unit', bytesOf(JSON.stringify({ ...HEADER }).replace('0.033', '1e999'), TRACKS)],
    ['no unit', header({ unit: 0 })],
    ['a unit that is too big', header({ unit: 1.01 })],
    ['an odd tick rate', header({ tickRate: 100 })],
    ['a hash that is none', header({ hash: 'x' })],
    ['a key nobody knows', header({ origin: [1, 2, 3] })],
    ['movement with a number for a flag', header({ movement: { airAccelerate: 1, autobhop: 1, bhopSpeedClamp: true, prestrafe: 'off', stamina: true } })],
    ['no ticks', header({ ticks: 0 })],
    ['half a tick', header({ ticks: 3.5 })],
    ['too many ticks', header({ ticks: REPLAY_LIMITS.ticks + 1 })],
    ['more ticks than the tracks have', header({ ticks: REPLAY_LIMITS.ticks })],
    ['fewer ticks than the tracks have', header({ ticks: 3 })],
    ['keys that go on for too long', track(5, 1, 0, 0, 0, 0, 0, 0, 0, 0)],
    ['keys for no ticks', track(0, 1, ...TRACKS)],
    ['an unknown key', track(4, 128, 4, 0, 0, 0, 0, 0, 0, 0, 0)],
    ['a number of five bytes', track(4, 1, 255, 255, 255, 255, 1, 0, 0, 0, 0, 0, 0, 0)],
    ['a number without an end', track(4, 1, ...Array.from({ length: 5000 }, () => 255))],
    ['a number with zeros in front', track(132, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)],
    ['a turn that is too big', track(4, 1, ...bigTurn, 0, 0, 0, 0, 0, 0, 0)],
    ['a turn of 0 that says it is one', track(4, 1, 1, 0, 0, 0, 0, 0, 0, 0)],
    ['something left over', [...bytesOf(HEADER, TRACKS), 0]],
  ])('is refused with %s', async (_, bytes) => {
    expect(await problemOf(pack(bytes))).toBe('broken');
  });

  it('is told apart when it comes from a newer version', async () => {
    expect(await problemOf(pack(bytesOf({ version: 2, blocks: [] }, [])))).toBe('newer-version');
  });

  it('is refused when it turns further than the physics is exact', async () => {
    const ticks = 100;
    const far: Replay = {
      header: { ...HEADER, ticks, unit: 1 },
      keys: new Uint16Array(ticks),
      yaw: new Int32Array(ticks).fill(MAX_TURN),
      pitch: new Int32Array(ticks),
    };
    await expect(encodeReplay(far)).rejects.toThrow(ReplayError);
  });

  it.each(['', 'a', 'abcde', '!!!!', 'ab cd', 'abcd==', 'AAAAAB', '\u{1f600}'])('is refused as the text %j', async (text) => {
    expect(await problemOf(text)).toBe('broken');
  });

  it('is refused by its length before anything is unpacked', async () => {
    const started = performance.now();
    expect(await problemOf('A'.repeat(REPLAY_LIMITS.text + 1))).toBe('too-big');
    expect(performance.now() - started).toBeLessThan(50);
  });

  it('can not fill the memory with a small file', async () => {
    // 190 MB in 190 KB.
    const packed = deflateRawSync(new Uint8Array(190 * 1024 * 1024));
    const whole = new Uint8Array(packed.length + 4);
    whole.set(packed);
    new DataView(whole.buffer).setUint32(packed.length, crc32(packed), true);
    const text = toBase64Url(whole);
    expect(text.length).toBeLessThan(REPLAY_LIMITS.text);
    const started = performance.now();
    expect(await problemOf(text)).toBe('too-big');
    expect(performance.now() - started).toBeLessThan(QUICK_MS);
  });

  it('is refused, or is the same run, with bytes after the packed ones and a checksum that fits', async () => {
    const packed = deflateRawSync(Uint8Array.from(bytesOf(HEADER, TRACKS)));
    const longer = Uint8Array.from([...packed, 1, 2, 3]);
    const whole = new Uint8Array(longer.length + 4);
    whole.set(longer);
    new DataView(whole.buffer).setUint32(longer.length, crc32(longer), true);
    const text = toBase64Url(whole);
    // Node 22 stops at the end of the packed bytes and says nothing. Newer ones and browsers refuse it.
    if ((await problemOf(text)) === 'none') expect(await decodeReplay(text)).toEqual(await decodeReplay(pack(bytesOf(HEADER, TRACKS))));
    else expect(await problemOf(text)).toBe('broken');
  });

  it('is refused when it is cut off anywhere, or any one bit is another', async () => {
    const text = pack(bytesOf(HEADER, TRACKS));
    for (let length = 0; length < text.length; length++) expect(await problemOf(text.slice(0, length))).toBe('broken');
    const bytes = Uint8Array.from(Buffer.from(text, 'base64url'));
    for (let bit = 0; bit < bytes.length * 8; bit++) {
      const flipped = bytes.slice();
      flipped[bit >> 3] = (flipped[bit >> 3] ?? 0) ^ (1 << (bit & 7));
      expect(await problemOf(toBase64Url(flipped))).toBe('broken');
    }
  });

  it('gives an answer for random bytes at every layer', async () => {
    const random = seededRandom(11);
    const junk = (length: number): Uint8Array => Uint8Array.from({ length }, () => Math.floor(random() * 256));
    const good = bytesOf(HEADER, TRACKS);
    const answers = new Map<string, number>();
    for (let index = 0; index < JUNK; index++) {
      const layer = index % 4;
      let text: string;
      if (layer === 0) text = toBase64Url(junk(1 + Math.floor(random() * 200)));
      else if (layer === 1) {
        // The checksum fits, so this one gets to the unpacking.
        const packed = junk(1 + Math.floor(random() * 200));
        const whole = new Uint8Array(packed.length + 4);
        whole.set(packed);
        new DataView(whole.buffer).setUint32(packed.length, crc32(packed), true);
        text = toBase64Url(whole);
      } else if (layer === 2) text = pack(junk(Math.floor(random() * 300)));
      else {
        const bytes = [...good];
        for (let change = 0; change < 3; change++) bytes[Math.floor(random() * bytes.length)] = Math.floor(random() * 256);
        text = pack(bytes);
      }
      const answer = await problemOf(text);
      answers.set(answer, (answers.get(answer) ?? 0) + 1);
    }
    // A changed letter in the id of the map or a changed turn is still a replay, just another one.
    expect(answers.get('broken')).toBeGreaterThan(JUNK * 0.75);
  });
});
