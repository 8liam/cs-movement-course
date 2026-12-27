import { describe, expect, it } from 'vitest';
import { bestOfAll, defaultSaved, parseSaved } from './storage';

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

describe('bestOfAll', () => {
  it('knows no score for a map with an awkward name', () => {
    expect(bestOfAll(defaultSaved(), 'constructor')).toBeUndefined();
    expect(bestOfAll(parseSaved('{"best":{}}'), 'toString')).toBeUndefined();
  });

  it.each([
    ['nothing yet', {}, {}, undefined],
    ['only a run without teleports', { kz: 31 }, {}, 31],
    ['only a run with teleports', {}, { kz: 28 }, 28],
    ['a faster run with teleports', { kz: 31 }, { kz: 28 }, 28],
    ['a faster run without', { kz: 25 }, { kz: 28 }, 25],
  ])('picks the best with %s', (_, best, bestWithTeleports, expected) => {
    expect(bestOfAll({ best, bestWithTeleports }, 'kz')).toBe(expected);
  });
});
