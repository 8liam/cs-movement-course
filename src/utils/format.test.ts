import { describe, expect, it } from 'vitest';
import { stageReached } from '../components/hud/hud.config';
import { score, seconds } from './format';

describe('a time on the screen', () => {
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
