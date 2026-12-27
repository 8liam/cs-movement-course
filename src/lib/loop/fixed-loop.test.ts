import { MAX_FRAME_TIME } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { FixedLoop } from './fixed-loop';

function countTicks(frames: readonly number[], tickRate: number): number {
  const loop = new FixedLoop();
  let ticks = 0;
  for (const frame of frames) loop.advance(frame, tickRate, () => ticks++);
  return ticks;
}

describe('FixedLoop', () => {
  it('runs the same number of ticks whatever the frame rate', () => {
    for (const fps of [30, 60, 144, 240, 500]) {
      const frames = Array.from({ length: fps * 2 }, () => 1 / fps);
      expect(Math.abs(countTicks(frames, 128) - 256)).toBeLessThanOrEqual(1);
    }
  });

  it('cuts a long frame short', () => {
    expect(countTicks([5], 128)).toBe(Math.floor(MAX_FRAME_TIME * 128));
  });

  it('reports where the picture is between two ticks', () => {
    const loop = new FixedLoop();
    expect(loop.advance(0.25 / 64, 64, () => {})).toBeCloseTo(0.25);
    expect(loop.advance(1 / 64, 64, () => {})).toBeCloseTo(0.25);
  });
});
