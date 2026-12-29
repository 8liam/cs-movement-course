import { describe, expect, it } from 'vitest';
import { bestOf, defaultSaved, keepBest, parseSaved, settleBest } from './storage';

describe('parseSaved', () => {
  it('reads back what was stored', () => {
    const saved = {
      personal: { sensitivity: 2.2, fov: 100, ghost: false, trainer: true },
      person: 42,
      login: 'some-one',
      pro: { bhop: 11.5, kz: 31 },
      tp: { kz: 28.5 },
      best: { surf: 9 },
      bestWithTeleports: {},
      stages: { pro: { surf: [300, null, 250] }, tp: {} },
    };
    expect(parseSaved(JSON.stringify(saved))).toEqual(saved);
  });

  it.each([
    ['nothing', null],
    ['broken JSON', '{'],
    ['a value out of range', '{"personal":{"sensitivity":900,"fov":90,"tickRate":128},"best":{}}'],
    ['the tick rate that players had before 0.5.0', '{"personal":{"sensitivity":1.5,"fov":90,"tickRate":64},"best":{}}'],
    ['a different shape', '[]'],
  ])('uses the defaults for %s', (_, raw) => {
    expect(parseSaved(raw)).toEqual(defaultSaved());
  });

  it('reads scores from before there were teleports', () => {
    const { personal } = defaultSaved();
    expect(parseSaved(JSON.stringify({ personal, best: { kz: 31 } }))).toEqual({
      personal,
      person: null,
      login: null,
      pro: {},
      tp: {},
      best: { kz: 31 },
      bestWithTeleports: {},
      stages: { pro: {}, tp: {} },
    });
  });

  it('keeps the good parts when one value is bad', () => {
    const raw = '{"personal":{"sensitivity":9,"fov":100,"tickRate":64},"best":{"bhop":9.9,"surf":"x"}}';
    expect(parseSaved(raw)).toEqual({
      personal: { ...defaultSaved().personal, fov: 100 },
      person: null,
      login: null,
      pro: {},
      tp: {},
      best: { bhop: 9.9 },
      bestWithTeleports: {},
      stages: { pro: {}, tp: {} },
    });
  });
});

describe('bestOf', () => {
  it('knows no score for a map with an awkward name', () => {
    expect(bestOf(defaultSaved(), 'constructor').pro).toBeUndefined();
    expect(bestOf(parseSaved('{"best":{}}'), 'toString').tp).toBeUndefined();
  });

  it('knows runs with and without teleports by themselves', () => {
    expect(bestOf({ ...defaultSaved(), pro: { kz: 31 }, tp: { kz: 28 } }, 'kz')).toEqual({ pro: 31, tp: 28 });
    expect(bestOf({ ...defaultSaved(), tp: { kz: 28 } }, 'kz')).toEqual({ pro: undefined, tp: 28 });
    // From before 0.5.0, as long as there is nothing newer.
    expect(bestOf({ ...defaultSaved(), tp: { kz: 28 }, best: { kz: 30 }, bestWithTeleports: { kz: 20 } }, 'kz')).toEqual({ pro: 30, tp: 28 });
  });
});

describe('keepBest', () => {
  const [before, after] = ['a'.repeat(64), 'b'.repeat(64)];

  it('starts over when the map changes, and keeps nothing for a room without a hash', () => {
    const saved = defaultSaved();
    expect(keepBest(saved, before, 'time', { value: 10, teleports: 0 })).toBe(true);
    expect(keepBest(saved, before, 'time', { value: 11, teleports: 0 })).toBe(false);
    expect(bestOf(saved, after)).toEqual({ pro: undefined, tp: undefined });
    expect(keepBest(saved, after, 'time', { value: 11, teleports: 0 })).toBe(true);
    expect(bestOf(saved, before)).toEqual({ pro: 10, tp: undefined });
    expect(keepBest(saved, undefined, 'time', { value: 1, teleports: 0 })).toBe(false);
  });

  it('has a best for runs with teleports and one for those without, and counts a longer jump as better', () => {
    const saved = defaultSaved();
    keepBest(saved, before, 'time', { value: 10, teleports: 0 });
    expect(keepBest(saved, before, 'time', { value: 12, teleports: 1 })).toBe(true);
    expect(keepBest(saved, before, 'time', { value: 12, teleports: 2 })).toBe(false);
    expect(keepBest(saved, before, 'time', { value: 9.5, teleports: 0 })).toBe(true);
    expect(bestOf(saved, before)).toEqual({ pro: 9.5, tp: 12 });
    keepBest(saved, after, 'distance', { value: 240, teleports: 0 });
    expect(keepBest(saved, after, 'distance', { value: 250, teleports: 0 })).toBe(true);
  });
});

describe('settleBest', () => {
  const NONE = { pro: undefined, tp: undefined };

  it('drops times from before 0.5.0 that no run stands for, and keeps the others', () => {
    const saved = { ...defaultSaved(), best: { kz: 20, other: 5 }, bestWithTeleports: { kz: 18 } };
    expect(settleBest(saved, 'kz', 'time', { pro: undefined, tp: 18 })).toBe(true);
    expect(bestOf(saved, 'kz')).toEqual({ pro: undefined, tp: 18 });
    expect(bestOf(saved, 'other').pro).toBe(5);
    expect(settleBest(saved, 'kz', 'time', { pro: undefined, tp: 18 })).toBe(false);
  });

  it('takes a run from another page, and keeps a time whose run had to make room', () => {
    const saved = { ...defaultSaved(), pro: { kz: 20 }, tp: { kz: 30 } };
    expect(settleBest(saved, 'kz', 'time', { pro: 19, tp: undefined })).toBe(true);
    expect(bestOf(saved, 'kz')).toEqual({ pro: 19, tp: 30 });
  });

  it('keeps old jumps, which have no runs', () => {
    const saved = { ...defaultSaved(), pro: { jump: 240 }, best: { jump: 250 } };
    settleBest(saved, 'jump', 'distance', NONE);
    expect(bestOf(saved, 'jump').pro).toBe(250);
  });
});
