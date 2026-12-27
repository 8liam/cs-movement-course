import { UNPACK_STEP } from './replay.config';
import { ReplayError } from './replay-error';

type Bytes = Uint8Array<ArrayBuffer>;

/** Hands over a little at a time, and no more before it was taken. */
async function feed(writable: WritableStream<Bytes>, bytes: Bytes, step: number): Promise<void> {
  const writer = writable.getWriter();
  for (let at = 0; at < bytes.length; at += step) {
    await writer.ready;
    await writer.write(bytes.subarray(at, at + step));
  }
  await writer.close();
}

async function collect(readable: ReadableStream<Uint8Array>, limit: number): Promise<Bytes> {
  const reader = readable.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      // Not waited for: what comes of it changes nothing any more.
      reader.cancel().catch(() => {});
      throw new ReplayError('too-big');
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

async function run(
  { readable, writable }: CompressionStream | DecompressionStream,
  bytes: Bytes,
  { step, limit }: { step: number; limit: number },
): Promise<Bytes> {
  const feeding = feed(writable, bytes, step);
  // When reading fails first, nobody waits for this one.
  feeding.catch(() => {});
  const result = await collect(readable, limit);
  await feeding;
  return result;
}

export function deflate(bytes: Bytes): Promise<Bytes> {
  return run(new CompressionStream('deflate-raw'), bytes, { step: Math.max(1, bytes.length), limit: Infinity });
}

/** Stops with an error as soon as more than `limit` bytes came out. */
export async function inflate(bytes: Bytes, limit: number): Promise<Bytes> {
  try {
    return await run(new DecompressionStream('deflate-raw'), bytes, { step: UNPACK_STEP, limit });
  } catch (error) {
    throw error instanceof ReplayError ? error : new ReplayError('broken', error);
  }
}
