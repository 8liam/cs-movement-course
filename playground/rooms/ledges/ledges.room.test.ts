import { describe, expect, it } from 'vitest';
import { TICK_RATES } from '../../../src/lib/storage/storage.config';
import { canLand } from '../../../src/lib/testing/jump-attempt';
import type { JumpAttempt } from '../../../src/lib/testing/jump-attempt';
import { describeRoom } from '../../../src/lib/testing/room-suite';
import { LEDGES } from './ledges.config';
import { LEDGES_ROOM } from './ledges.room';

const TAKEOFFS = [110, 125, 140, 155, 170] as const;

describeRoom(LEDGES_ROOM);

describe.each(TICK_RATES)('ledges at %i ticks', (rate) => {
  const [first] = LEDGES;
  if (first === undefined) throw new Error('No ledges.');
  const attempt = (duck: JumpAttempt['duck']): boolean =>
    canLand(LEDGES_ROOM, { from: [0, -100], height: 0, target: first, aim: [0, -480], duck, takeoffs: TAKEOFFS }, rate);

  it('takes a duck jump to get onto the first one', () => {
    expect(attempt('never')).toBe(false);
    expect(attempt('early')).toBe(true);
  });
});
