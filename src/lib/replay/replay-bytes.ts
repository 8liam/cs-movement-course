import { MAX_VARINT_BYTES } from './replay.config';
import { ReplayError } from './replay-error';

const MORE = 0x80;
const LOW_BITS = 0x7f;
const BITS = 7;

export function writeVarint(bytes: number[], value: number): void {
  let rest = value;
  while (rest > LOW_BITS) {
    bytes.push((rest & LOW_BITS) | MORE);
    rest >>>= BITS;
  }
  bytes.push(rest);
}

/** Small numbers of either sign as small numbers without one: 0, -1, 1, -2, 2 become 0, 1, 2, 3, 4. */
export function toZigzag(value: number): number {
  return value < 0 ? -2 * value - 1 : 2 * value;
}

export function fromZigzag(value: number): number {
  return value % 2 === 0 ? value / 2 : -(value + 1) / 2;
}

/** Reads from front to back and throws a ReplayError rather than go past the end. */
export class ByteReader {
  private readonly bytes: Uint8Array;
  private at = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  get isAtEnd(): boolean {
    return this.at === this.bytes.length;
  }

  take(length: number): Uint8Array {
    if (length > this.bytes.length - this.at) throw new ReplayError('broken', 'Ends too soon.');
    this.at += length;
    return this.bytes.subarray(this.at - length, this.at);
  }

  /** Every number has one spelling: a longer one with zeros in front is an error. */
  varint(max: number): number {
    let value = 0;
    for (let index = 0; index < MAX_VARINT_BYTES; index++) {
      const byte = this.bytes[this.at++];
      if (byte === undefined) throw new ReplayError('broken', 'Ends too soon.');
      value += (byte & LOW_BITS) * 2 ** (BITS * index);
      if (byte >= MORE) continue;
      if ((byte === 0 && index > 0) || value > max) break;
      return value;
    }
    throw new ReplayError('broken', 'A number is out of range.');
  }
}

const CRC_POLYNOMIAL = 0xedb88320;
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ CRC_POLYNOMIAL : value >>> 1;
  return value;
});

/** CRC-32, as zip files have it. */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0);
  return (crc ^ 0xffffffff) >>> 0;
}

/** More at once would be too many arguments for some browsers. */
const TEXT_STEP = 4096;
const BASE64URL = /^[\w-]+$/;

export function toBase64Url(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += TEXT_STEP) {
    text += String.fromCharCode(...bytes.subarray(at, at + TEXT_STEP));
  }
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  if (!BASE64URL.test(text) || text.length % 4 === 1) throw new ReplayError('broken', 'Not base64url.');
  const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
  // The last character can hold bits that belong to no byte.
  if (toBase64Url(bytes) !== text) throw new ReplayError('broken', 'Not base64url as it is written here.');
  return bytes;
}
