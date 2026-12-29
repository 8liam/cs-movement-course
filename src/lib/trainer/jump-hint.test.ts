import { describe, expect, it } from 'vitest';
import { hintFor } from './jump-hint';
import type { JumpStrafes } from './strafe-trainer.types';

function jump(wasted: Partial<JumpStrafes['wasted']>, ticks = 90): Parameters<typeof hintFor>[0] {
  return { ticks, possible: 100, wasted: { slow: 0, fast: 0, 'wrong-left': 0, 'wrong-right': 0, forward: 0, back: 0, both: 0, none: 0, ...wasted } };
}

describe('the hint after a jump', () => {
  it('is not there after a good jump, a short one, or one that could gain nothing', () => {
    expect(hintFor(jump({ slow: 40, fast: 10, forward: 5 }), 128)).toBeNull();
    expect(hintFor(jump({ slow: 100 }, 30), 128)).toBeNull();
    expect(hintFor(jump({ slow: 100 }, 30), 64)).toBe('slow');
    expect(hintFor({ ...jump({}), possible: 0 }, 128)).toBeNull();
  });

  it('is about the mistake that matters most, and a wrong key matters sooner', () => {
    expect(hintFor(jump({ slow: 60, fast: 20 }), 128)).toBe('slow');
    expect(hintFor(jump({ slow: 55, 'wrong-left': 40 }), 128)).toBe('wrong-left');
  });
});
