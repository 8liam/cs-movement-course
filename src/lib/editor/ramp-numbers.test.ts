import { describe, expect, it } from 'vitest';
import type { RampPart } from '../map-file/map-file.types';
import { layRamp, leastRampLength, mostRampTurn } from '../room/ramp';
import { mapWith } from '../testing/map-files';
import { readPart } from './check';
import { MapEditor } from './map-editor';
import { bendsToRider, chainRamp, fitRamp, rampCursor, rampWarning, withRampNumber } from './ramp-numbers';
import { RAMP_KEYS } from './ramp-numbers.config';

const STRAIGHT: RampPart = { id: 'ramp', type: 'ramp', at: [0, 512, 0], yaw: 0, face: 'right', length: 1200, fall: 0.3, width: 320, steepness: 1.25 };
const BENT: RampPart = { ...STRAIGHT, turn: 45, fallAtEnd: 0.1 };

describe('a number that is pulled', () => {
  it('stops on the grid, and at the number it came from', () => {
    expect(fitRamp(STRAIGHT, 'length', 1391, 16)).toEqual({ value: 1392, why: null });
    expect(fitRamp({ ...STRAIGHT, length: 1201.5 }, 'length', 1202, 16).value).toBe(1201.5);
    expect(fitRamp(STRAIGHT, 'length', 1391.237, null).value).toBe(1391.24);
    expect(fitRamp(STRAIGHT, 'turn', 32.6, 16).value).toBe(35);
    expect(fitRamp(STRAIGHT, 'fall', 0.33, 16).value).toBe(0.35);
  });

  it('says why a bent ramp gets no shorter, and stops on the first line of the grid that is long enough', () => {
    const least = leastRampLength(BENT);
    const { value, why } = fitRamp(BENT, 'length', 1, 16);
    expect(value).toBeGreaterThanOrEqual(least);
    expect(value - least).toBeLessThan(16);
    expect(why).toBe(`A bend of 45° needs a length of ${least} or more`);
  });

  it.each([1, -1])('bends as far as the length allows and no further, both ways (%i)', (way) => {
    const wide = { ...STRAIGHT, back: 320 };
    const { value, why } = fitRamp(wide, 'turn', way * 350, 16);
    const most = mostRampTurn({ ...wide, turn: way * 350 });
    expect(Math.abs(value)).toBeLessThanOrEqual(most);
    expect(Math.abs(value)).toBeGreaterThan(most - 5);
    expect(Math.sign(value)).toBe(way);
    expect(why).toBe(`With a length of 1200 it bends ${most}° at most`);
  });

  it.each(RAMP_KEYS)('is always one that the format takes: %s', (key) => {
    for (const part of [STRAIGHT, BENT, { ...BENT, face: 'left', turn: -90, length: 2400 } as const]) {
      for (const wanted of [-1e5, -400, -3, -0.01, 0, 0.7, 5, 333, 4000, 1e5]) {
        for (const grid of [null, 0.125, 16, 256]) {
          const { value } = fitRamp(part, key, wanted, grid);
          const reading = readPart({ ...withRampNumber(part, key, value), at: [0, 0, 0] });
          // How far a map reaches is the only thing left that the editor itself looks after.
          if (!reading.ok) expect(reading.problems.map(({ message }) => message).join()).toMatch(/65,?536|far/);
        }
      }
    }
  });
});

it('warns when it bends to the side that is ridden, whichever face that is', () => {
  expect(bendsToRider({ ...STRAIGHT, turn: 30 })).toBe(false);
  expect(bendsToRider({ ...STRAIGHT, turn: -30 })).toBe(true);
  expect(bendsToRider({ ...STRAIGHT, face: 'left', turn: 30 })).toBe(true);
  expect(bendsToRider({ ...STRAIGHT, face: 'left', turn: -30 })).toBe(false);
  expect(rampWarning({ ...STRAIGHT, turn: -30 }, 'turn')).toContain('where players ride');
  expect(rampWarning({ ...STRAIGHT, turn: -30 }, 'length')).toBeNull();
});

describe('the next ramp', () => {
  it.each([false, true])('begins exactly where the last one ends, and runs on the same way (keeps the bend: %s)', (keepsBend) => {
    const editor = new MapEditor(mapWith({ parts: [BENT] }));
    let last = BENT;
    for (let count = 0; count < 4; count++) {
      const from = last;
      expect(editor.change('Next', (map) => chainRamp(map, from, keepsBend))).toEqual({ ok: true });
      const [thing] = editor.selected();
      if (thing?.kind !== 'part' || thing.item.type !== 'ramp') throw new Error('It is a ramp.');
      const next = thing.item;
      const { end } = layRamp({ at: from.at, yaw: from.yaw ?? 0 }, from);
      for (const axis of [0, 1, 2] as const) expect(next.at[axis]).toBeCloseTo(end.at[axis], 6);
      expect(Math.cos(((next.yaw ?? 0) - end.yaw) * (Math.PI / 180))).toBeCloseTo(1, 9);
      expect(next.fall).toBe(from.fallAtEnd ?? from.fall);
      expect(next.turn).toBe(keepsBend ? 45 : undefined);
      last = next;
    }
  });

  it('has whole numbers where the last one ends on whole numbers', () => {
    const { map } = chainRamp(mapWith({ parts: [STRAIGHT] }), STRAIGHT, false);
    expect(map.parts.at(-1)).toMatchObject({ at: [0, 152, -1200], yaw: 0 });
  });
});

it('is cut at a share where the solid is', () => {
  expect(rampCursor(STRAIGHT, 0)).toEqual({ at: STRAIGHT.at, yaw: 0 });
  expect(rampCursor(STRAIGHT, 0.5).at[2]).toBeCloseTo(-600);
});
