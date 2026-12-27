import type { PlayerController } from '@unsurf/cs-movement';

const FNV_START = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const VALUES = 8;
const HEX_DIGITS = 8;

/** One short text for a whole run: two runs with the same one went the same way (FNV-1a over the exact numbers). */
export class RunChecksum {
  private readonly values = new DataView(new ArrayBuffer(VALUES * Float64Array.BYTES_PER_ELEMENT));
  private hash = FNV_START;

  add({ origin, velocity, yaw, pitch }: PlayerController): void {
    const { values } = this;
    const numbers = [origin.x, origin.y, origin.z, velocity.x, velocity.y, velocity.z, yaw, pitch];
    // Adding 0 turns -0 into 0: they are the same place.
    for (const [index, number] of numbers.entries()) values.setFloat64(index * Float64Array.BYTES_PER_ELEMENT, number + 0);
    for (let at = 0; at < values.byteLength; at++) this.hash = Math.imul(this.hash ^ values.getUint8(at), FNV_PRIME);
  }

  /** Eight hex digits. */
  text(): string {
    return (this.hash >>> 0).toString(16).padStart(HEX_DIGITS, '0');
  }
}
