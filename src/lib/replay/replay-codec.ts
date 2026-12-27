import { MAX_TURN } from '../input/view-angles.config';
import { deflate, inflate } from './deflate';
import { ALL_KEYS, CHECKSUM_BYTES, FILE_FORMAT, REPLAY_LIMITS, REPLAY_VERSION } from './replay.config';
import { ByteReader, crc32, fromBase64Url, fromZigzag, toBase64Url, toZigzag, writeVarint } from './replay-bytes';
import { ReplayError } from './replay-error';
import { fileSchema, headerSchema, newerSchema } from './replay-schema';
import type { ReplayHeader } from './replay-schema';
import type { Replay } from './replay.types';

/** Two turns can be this far apart. The 1 makes room for "no turn", which is 0. */
const MAX_CHANGE = toZigzag(2 * MAX_TURN) + 1;

function writeKeys(bytes: number[], keys: Uint16Array): void {
  for (let from = 0; from < keys.length; ) {
    const held = keys[from] ?? 0;
    let to = from + 1;
    while (to < keys.length && keys[to] === held) to++;
    writeVarint(bytes, to - from);
    writeVarint(bytes, held);
    from = to;
  }
}

function readKeys(reader: ByteReader, ticks: number): Uint16Array {
  const keys: number[] = [];
  while (keys.length < ticks) {
    const length = reader.varint(ticks - keys.length);
    if (length === 0) throw new ReplayError('broken', 'Keys for no ticks.');
    const held = reader.varint(ALL_KEYS);
    for (let count = 0; count < length; count++) keys.push(held);
  }
  return Uint16Array.from(keys);
}

/** A hand speeds up and slows down, so the change since the last turn is smaller than the turn itself. */
function writeTurns(bytes: number[], turns: Int32Array): void {
  let last = 0;
  for (const turn of turns) {
    if (turn === 0) {
      bytes.push(0);
      continue;
    }
    writeVarint(bytes, toZigzag(turn - last) + 1);
    last = turn;
  }
}

function readTurns(reader: ByteReader, ticks: number): Int32Array {
  const turns: number[] = [];
  let last = 0;
  while (turns.length < ticks) {
    const change = reader.varint(MAX_CHANGE);
    if (change === 0) {
      turns.push(0);
      continue;
    }
    last += fromZigzag(change - 1);
    if (last === 0 || Math.abs(last) > MAX_TURN) throw new ReplayError('broken', 'A turn is out of range.');
    turns.push(last);
  }
  return Int32Array.from(turns);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new ReplayError('broken', error);
  }
}

function readHeader(bytes: Uint8Array): ReplayHeader {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    throw new ReplayError('broken', error);
  }
  const json = parseJson(text);
  const header = headerSchema.safeParse(json);
  if (header.success) return header.data;
  throw new ReplayError(newerSchema.safeParse(json).success ? 'newer-version' : 'broken', header.error);
}

function checkTracks({ header: { ticks, unit }, keys, yaw, pitch }: Replay): void {
  if ([keys, yaw, pitch].some(({ length }) => length !== ticks)) throw new ReplayError('broken', 'A track is too short.');
  if (keys.some((held) => held > ALL_KEYS)) throw new ReplayError('broken', 'A key is unknown.');
  if ([yaw, pitch].some((turns) => turns.some((turn) => Math.abs(turn) > MAX_TURN))) {
    throw new ReplayError('broken', 'A turn is out of range.');
  }
  const counts = yaw.reduce((sum, turn) => sum + Math.abs(turn), 0);
  if (counts * unit > REPLAY_LIMITS.turned) throw new ReplayError('broken', 'Turns too far.');
}

/** Throws for a replay that `decodeReplay` would not take back. Gives the header without anything foreign. */
export function checkReplay(replay: Replay): ReplayHeader {
  const parsed = headerSchema.safeParse(replay.header);
  if (!parsed.success) throw new ReplayError('broken', parsed.error);
  checkTracks(replay);
  return parsed.data;
}

/** A replay as text: base64url, for a link or a file. */
export async function encodeReplay(replay: Replay): Promise<string> {
  const header = new TextEncoder().encode(JSON.stringify(checkReplay(replay)));
  if (header.length > REPLAY_LIMITS.header) throw new ReplayError('broken', 'The header is too long.');
  const bytes: number[] = [];
  writeVarint(bytes, header.length);
  for (const byte of header) bytes.push(byte);
  writeKeys(bytes, replay.keys);
  writeTurns(bytes, replay.yaw);
  writeTurns(bytes, replay.pitch);
  const packed = await deflate(Uint8Array.from(bytes));
  const whole = new Uint8Array(packed.length + CHECKSUM_BYTES);
  whole.set(packed);
  new DataView(whole.buffer).setUint32(packed.length, crc32(packed), true);
  const text = toBase64Url(whole);
  if (text.length > REPLAY_LIMITS.text) throw new ReplayError('too-long');
  return text;
}

/** Reads what a stranger may have written. Anything wrong with it is a ReplayError. */
export async function decodeReplay(text: string): Promise<Replay> {
  if (text.length > REPLAY_LIMITS.text) throw new ReplayError('too-big');
  const whole = fromBase64Url(text);
  if (whole.length <= CHECKSUM_BYTES) throw new ReplayError('broken', 'Ends too soon.');
  const packed = whole.subarray(0, -CHECKSUM_BYTES);
  const checksum = new DataView(whole.buffer).getUint32(packed.length, true);
  if (checksum !== crc32(packed)) throw new ReplayError('broken', 'The checksum is wrong.');
  const reader = new ByteReader(await inflate(packed, REPLAY_LIMITS.unpacked));
  const header = readHeader(reader.take(reader.varint(REPLAY_LIMITS.header)));
  const keys = readKeys(reader, header.ticks);
  const yaw = readTurns(reader, header.ticks);
  const pitch = readTurns(reader, header.ticks);
  if (!reader.isAtEnd) throw new ReplayError('broken', 'Something is left over.');
  const replay = { header, keys, yaw, pitch };
  checkTracks(replay);
  return replay;
}

/** The text of a `.replay.json` file around an encoded replay. */
export function toReplayFile(data: string): string {
  return `${JSON.stringify({ format: FILE_FORMAT, version: REPLAY_VERSION, data })}\n`;
}

/** The encoded replay in the text of a file. */
export function fromReplayFile(text: string): string {
  if (text.length > REPLAY_LIMITS.file) throw new ReplayError('too-big');
  const json = parseJson(text);
  const file = fileSchema.safeParse(json);
  if (file.success) return file.data.data;
  throw new ReplayError(newerSchema.safeParse(json).success ? 'newer-version' : 'broken', file.error);
}
