import { describe, expect, it } from 'vitest';
import { turnPoint } from '../geometry/turn';
import { isRampTooShort, layRamp, leastRampLength, mostRampTurn, rampPieces } from './ramp';
import { LEAST_TURN } from './ramp.config';
import type { RampShape } from './ramp.types';

const RAMP: RampShape = { face: 'right', length: 1000, fall: 0.25, width: 200, steepness: 1.25 };

describe('the least length of a ramp', () => {
  it.each([
    ['the back, when it bends away from the face', { turn: 180 }, 40],
    ['a wide back', { turn: 180, back: 300 }, 300],
    ['the face, when it bends toward it', { turn: -180 }, 200],
  ] as const)('comes from %s', (_what, more, reach) => {
    const least = leastRampLength({ ...RAMP, ...more });
    const pieces = 72;
    expect(least).toBeCloseTo(reach * Math.PI + pieces * 0.01, 1);
    expect(isRampTooShort({ ...RAMP, ...more, length: least })).toBe(false);
    expect(isRampTooShort({ ...RAMP, ...more, length: least - 0.02 })).toBe(true);
    // The ridge is further from the middle of the bend than the solid reaches.
    expect(least / Math.PI).toBeGreaterThan(reach);
  });

  it('is next to nothing for a straight one, and enough for each piece of one that sags', () => {
    expect(leastRampLength(RAMP)).toBe(0.01);
    expect(leastRampLength({ ...RAMP, fall: 1, fallAtEnd: 0 })).toBe(0.2);
  });

  it('goes with the most turn for a length', () => {
    const tight = { ...RAMP, turn: -180, length: 300 };
    const most = mostRampTurn(tight);
    expect(isRampTooShort({ ...tight, turn: -most })).toBe(false);
    expect(isRampTooShort({ ...tight, turn: -most - 1 })).toBe(true);
  });
});

it('keeps the order of its edges all the way around the tightest bend', () => {
  const shape = { ...RAMP, turn: -300 };
  const { ramp } = layRamp({ at: [0, 0, 0], yaw: 0 }, { ...shape, length: leastRampLength(shape) });
  // On the inside no edge runs back.
  for (const [index, foot] of ramp.foot.slice(1).entries()) {
    const [from, to, before] = [ramp.ridge[index], ramp.ridge[index + 1], ramp.foot[index]];
    if (from === undefined || to === undefined || before === undefined) throw new Error('No cut.');
    expect((to[0] - from[0]) * (foot[0] - before[0]) + (to[2] - from[2]) * (foot[2] - before[2])).toBeGreaterThan(0);
  }
});

it('is straight when it hardly bends', () => {
  const straight = layRamp({ at: [1, 2, 3], yaw: 20 }, RAMP);
  for (const turn of [1e-320, -1e-12, LEAST_TURN / 2]) expect(layRamp({ at: [1, 2, 3], yaw: 20 }, { ...RAMP, turn })).toEqual(straight);
});

it.each([1, 2, 3] as const)('is exact after %i quarter turns', (turns) => {
  const corners = (yaw: number): unknown => rampPieces(layRamp({ at: [0, 0, 0], yaw }, RAMP).ramp).map(({ points }) => points);
  const pieces = rampPieces(layRamp({ at: [0, 0, 0], yaw: 0 }, RAMP).ramp);
  expect(corners(turns * 90)).toEqual(pieces.map(({ points }) => points.map((point) => turnPoint(point, turns))));
});
