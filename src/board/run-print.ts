import { createHash } from 'node:crypto';
import type { Replay } from '../lib/replay/replay.types';

/**
 * Names a run by its decoded ticks. The same run can be written as different text, so text is never compared.
 * The degrees for one count are left out: somebody could change them a little in a run that never turns, and
 * send it as their own.
 */
export function printOf({ header: { tickRate, ticks }, keys, yaw, pitch }: Replay): string {
  const words = new Int32Array(2 + 3 * ticks);
  words.set([tickRate, ticks]);
  words.set(keys, 2);
  words.set(yaw, 2 + ticks);
  words.set(pitch, 2 + 2 * ticks);
  return createHash('sha256').update(words).digest('hex');
}
