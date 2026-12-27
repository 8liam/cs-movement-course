import { describe, expect, it } from 'vitest';
import { layMap } from '../../lib/map-file/lay-map';
import { KEY_BITS, REPLAY_VERSION } from '../../lib/replay/replay.config';
import type { Replay } from '../../lib/replay/replay.types';
import { PHYSICS_VERSION } from '../../lib/sandbox/sandbox.config';
import { mapWith } from '../../lib/testing/map-files';
import { handOf } from './hand-limits';

const TICKS = 64;
const room = layMap(mapWith());

function replayOf({ keys = [], yaw = [], pitch = [] }: { readonly keys?: readonly number[]; readonly yaw?: readonly number[]; readonly pitch?: readonly number[] }): Replay {
  const track = (values: readonly number[]): number[] => Array.from({ length: TICKS }, (_, tick) => values[tick] ?? 0);
  return {
    header: { version: REPLAY_VERSION, map: 'test', hash: '0'.repeat(64), physics: PHYSICS_VERSION, tickRate: 64, unit: 0.022, ticks: TICKS },
    keys: Uint16Array.from(track(keys)),
    yaw: Int32Array.from(track(yaw)),
    pitch: Int32Array.from(track(pitch)),
  };
}

describe('handOf', () => {
  it('takes a calm hand for one', () => {
    expect(handOf(room, replayOf({ keys: Array.from({ length: 10 }, () => KEY_BITS.left), yaw: [100, 200, 100] })).isHuman).toBe(true);
  });

  it.each([
    ['a key that is down for a tick', { keys: [KEY_BITS.left] }],
    ['both strafe keys', { keys: Array.from({ length: 10 }, () => KEY_BITS.left | KEY_BITS.right) }],
    ['a view that jumps to a side', { yaw: [2000] }],
    ['a view that jumps up', { pitch: [2000] }],
  ])('does not take %s for a hand', (_, tracks) => {
    expect(handOf(room, replayOf(tracks)).isHuman).toBe(false);
  });
});
