import { describe, expect, it } from 'vitest';
import { bestOf, defaultSaved, keepBest, parseSaved } from './storage';

describe('parseSaved', () => {
  it('reads back what was stored', () => {
    const saved = {
      personal: { sensitivity: 2.2, fov: 100, tickRate: 64, ghost: false },
      best: { bhop: 11.5, kz: 31 },
      bestWithTeleports: { kz: 28.5 },
    };
    expect(parseSaved(JSON.stringify(saved))).toEqual(saved);
  });

  it.each([
    ['nothing', null],
    ['broken JSON', '{'],
    ['a value out of range', '{"personal":{"sensitivity":900,"fov":90,"tickRate":128},"best":{}}'],
    ['an odd tick rate', '{"personal":{"sensitivity":1.5,"fov":90,"tickRate":7},"best":{}}'],
    ['a different shape', '[]'],
  ])('uses the defaults for %s', (_, raw) => {
    expect(parseSaved(raw)).toEqual(defaultSaved());
  });

  it('reads scores from before there were teleports', () => {
    const { personal } = defaultSaved();
    expect(parseSaved(JSON.stringify({ personal, best: { kz: 31 } }))).toEqual({
      personal,
      best: { kz: 31 },
      bestWithTeleports: {},
    });
  });

  it('keeps the good parts when one value is bad', () => {
    const raw = '{"personal":{"sensitivity":9,"fov":100,"tickRate":64},"best":{"bhop":9.9,"surf":"x"}}';
    expect(parseSaved(raw)).toEqual({
      personal: { ...defaultSaved().personal, fov: 100, tickRate: 64 },
      best: { bhop: 9.9 },
      bestWithTeleports: {},
    });
  });
});

describe('bestOf', () => {
  it('knows no score for a map with an awkward name', () => {
    expect(bestOf(defaultSaved(), 'constructor').any).toBeUndefined();
    expect(bestOf(parseSaved('{"best":{}}'), 'toString').any).toBeUndefined();
  });

  it.each([
    ['nothing yet', {}, {}, undefined],
    ['only a run without teleports', { kz: 31 }, {}, 31],
    ['only a run with teleports', {}, { kz: 28 }, 28],
    ['a faster run with teleports', { kz: 31 }, { kz: 28 }, 28],
    ['a faster run without', { kz: 25 }, { kz: 28 }, 25],
  ])('picks the best with %s', (_, best, bestWithTeleports, expected) => {
    expect(bestOf({ best, bestWithTeleports }, 'kz').any).toBe(expected);
  });
});

describe('keepBest', () => {
  const [before, after] = ['a'.repeat(64), 'b'.repeat(64)];

  it('starts over when the map changes, and keeps nothing for a room without a hash', () => {
    const saved = defaultSaved();
    expect(keepBest(saved, before, 'time', { value: 10, teleports: 0 })).toBe(true);
    expect(keepBest(saved, before, 'time', { value: 11, teleports: 0 })).toBe(false);
    expect(bestOf(saved, after)).toEqual({ any: undefined, pro: undefined });
    expect(keepBest(saved, after, 'time', { value: 11, teleports: 0 })).toBe(true);
    expect(bestOf(saved, before)).toEqual({ any: 10, pro: 10 });
    expect(keepBest(saved, undefined, 'time', { value: 1, teleports: 0 })).toBe(false);
  });

  it('counts a run with teleports only when it beats every other, and a longer jump as better', () => {
    const saved = defaultSaved();
    keepBest(saved, before, 'time', { value: 10, teleports: 0 });
    expect(keepBest(saved, before, 'time', { value: 10, teleports: 1 })).toBe(false);
    expect(keepBest(saved, before, 'time', { value: 9, teleports: 1 })).toBe(true);
    expect(keepBest(saved, before, 'time', { value: 9.5, teleports: 0 })).toBe(true);
    expect(bestOf(saved, before)).toEqual({ any: 9, pro: 9.5 });
    keepBest(saved, after, 'distance', { value: 240, teleports: 0 });
    expect(keepBest(saved, after, 'distance', { value: 250, teleports: 0 })).toBe(true);
  });
});
