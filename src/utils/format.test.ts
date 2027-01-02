import { describe, expect, it } from 'vitest';
import { stageReached } from '../components/hud/hud.config';
import { perSecond } from '../lib/room/tick-rate';
import { difference, score, seconds } from './format';

describe('a time on the screen', () => {
  it.each([66, 100] as const)('has the same two digits as the exact time, rounded up, at %i ticks', (tickRate) => {
    // Hundredths as whole numbers: 1.5 of them in a tick of 66, one in a tick of 100.
    const [times, by] = tickRate === 66 ? [3, 2] : [1, 1];
    for (let ticks = 0; ticks <= 3600 * tickRate; ticks++) {
      const shown = seconds(ticks / perSecond(tickRate));
      const wanted = (Math.ceil((ticks * times) / by) / 100).toFixed(2);
      if (shown !== wanted) throw new Error(`${ticks} ticks are ${wanted}, and it shows ${shown}.`);
    }
  });

  it.each([64, 128])('is never faster than the run, and less than a hundredth slower, at %i ticks', (tickRate) => {
    for (let ticks = 0; ticks <= 3600 * tickRate; ticks += 7) {
      const time = ticks / tickRate;
      const shown = Number(seconds(time));
      if (shown < time || shown - time >= 0.01) throw new Error(`${ticks} ticks are ${time}, and it shows ${shown}.`);
    }
  });

  it('is the same on the clock, in a score and at a stage, which has its own number', () => {
    const time = 1281 / 128;
    expect(seconds(time)).toBe('10.01');
    expect(score(time, 'time')).toBe('10.01 s');
    expect(stageReached(1, time)).toBe('STAGE 1  10.01 s');
  });
});

describe('the difference between two times', () => {
  it.each([
    [1240, 1280, 128, '-0.31'],
    [1280, 1240, 128, '+0.31'],
    [640, 640, 64, '0.00'],
    [641, 640, 64, '+0.02'],
    // 6.2421875 and 6.25 both show 6.25.
    [799, 800, 128, '-1 tick'],
    [800, 799, 128, '+1 tick'],
  ])('of %d and %d ticks at %d is %s', (ticks, than, rate, text) => {
    expect(difference(ticks / rate, than / rate, rate)).toBe(text);
  });
});
