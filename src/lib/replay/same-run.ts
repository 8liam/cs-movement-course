import type { Replay } from './replay.types';

function isSame(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false;
  return true;
}

/** The same keys and turns. The texts of one run can differ: each browser packs them in its own way. */
export function isSameRun(a: Replay, b: Replay): boolean {
  return a.header.tickRate === b.header.tickRate && isSame(a.keys, b.keys) && isSame(a.yaw, b.yaw) && isSame(a.pitch, b.pitch);
}
