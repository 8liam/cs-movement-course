import { describe, expect, it } from 'vitest';
import { AT_REST, press, rest, strafesIn } from './fingers';
import type { Fingers } from './fingers';
import { HUMAN } from './hand-limits.config';

const DT = 1 / 64;
const keys = { forward: false, back: false, jump: false, duck: false, walk: false, reset: false };
const player = (side: 'left' | 'right' | 'both' | null, isFlying = true) => ({
  input: { ...keys, left: side === 'left' || side === 'both', right: side === 'right' || side === 'both' },
  onGround: !isFlying,
  onLadder: false,
  surfing: false,
});

describe('press', () => {
  it('keeps a key down for as long as a finger needs', () => {
    let fingers: Fingers = press(player('left'), AT_REST);
    let ticks = 0;
    for (; ticks < 64; ticks++) {
      fingers = rest(player(null), fingers, DT);
      const now = player('right');
      fingers = press(now, fingers);
      if (now.input.right) break;
      expect(now.input.left).toBe(true);
    }
    expect((ticks + 1) * DT).toBeGreaterThan(HUMAN.press);
    expect(ticks * DT).toBeLessThanOrEqual(HUMAN.press);
  });

  it('never holds both strafe keys', () => {
    const now = player('both');
    press(now, AT_REST);
    expect(now.input).toMatchObject({ left: false, right: false });
  });

  it('has only so many strafes for a flight, and gets them back on the ground', () => {
    let fingers: Fingers = AT_REST;
    let strafes = 0;
    for (let tick = 0; tick < 40; tick++) {
      const now = player(Math.floor(tick / 5) % 2 === 0 ? 'left' : 'right');
      const next = press(now, fingers);
      if (next.held !== fingers.held) strafes++;
      fingers = rest(now, next, DT);
    }
    expect(strafes).toBeLessThanOrEqual(strafesIn(40 * DT));
    expect(rest(player(null, false), fingers, DT)).toMatchObject({ strafes: 0, inAir: 0 });
  });
});
