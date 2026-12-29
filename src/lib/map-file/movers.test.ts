import { describe, expect, it } from 'vitest';
import { FIXTURE_TEXTS, mustRead } from '../testing/map-files';
import { booster, moverMap, platform } from '../testing/mover-rooms';
import { layMap } from './lay-map';
import { LIMITS } from './map-file.config';
import type { MapFile, MapPart, Problem } from './map-file.types';
import { hashInput, mapHash } from './map-hash';
import { leastSeconds } from './part-checks';
import { readMap } from './read-map';
import { writeMap } from './write-map';

function problemsOf(parts: readonly object[]): readonly Problem[] {
  const reading = readMap(JSON.stringify({ ...moverMap([]), parts }));
  return reading.ok ? [] : reading.problems;
}

function warningsOf(parts: readonly MapPart[], more: Partial<Omit<MapFile, 'parts'>> = {}): readonly string[] {
  const reading = readMap(writeMap(moverMap(parts, more)));
  if (!reading.ok) throw new Error(reading.problems[0]?.message);
  return reading.warnings.map(({ message }) => message);
}

describe('a file with platforms and boosters', () => {
  it('comes back as it was written, one part on a line', () => {
    const map = moverMap([platform({ yaw: 20, wait: 1, offset: 0.5, surface: 'glass' }), booster({ yaw: 90 })]);
    const text = writeMap(map);
    expect(mustRead(text)).toEqual(map);
    expect(text).toContain('{ "id": "lift", "type": "platform", "yaw": 20, "min": [-64, 0, -200], "max": [64, 16, -72], "travel": [0, 128, 0], "seconds": 2, "wait": 1, "offset": 0.5, "surface": "glass" }');
    expect(text).toContain('{ "id": "pad", "type": "booster", "yaw": 90, "pitch": 90, "min": [-64, 0, -200], "max": [64, 8, -72], "speed": 600 }');
  });

  it.each<[string, object, string]>([
    ['takes no time', platform({ seconds: 0 }), 'Platform "lift": seconds has to be at least 0.1. It is 0.'],
    ['takes too long', platform({ seconds: 601 }), 'Platform "lift": seconds has to be at most 600. It is 601.'],
    ['waits too long', platform({ wait: 601 }), 'Platform "lift": wait has to be at most 600. It is 601.'],
    ['begins before it began', platform({ offset: -1 }), 'Platform "lift": offset has to be at least 0. It is -1.'],
    ['is too fast', platform({ travel: [0, 7000, 0], seconds: 1 }), 'Platform "lift": it is too fast. It goes 7000 units a second, and 3500 is the most. Make seconds at least 2, or travel shorter.'],
    ['leaves the world', platform({ travel: [0, 0, -65_500], seconds: 600 }), 'Platform "lift": it reaches too far out. Everything has to stay within 65536 units of the middle of the map.'],
    ['pushes backwards', booster({ speed: -5 }), 'Booster "pad": speed has to be at least 1. It is -5.'],
    ['pushes faster than anybody goes', booster({ speed: 3501 }), 'Booster "pad": speed has to be at most 3500. It is 3501.'],
    ['looks over its back', booster({ pitch: 91 }), 'Booster "pad": pitch has to be at most 90. It is 91.'],
    ['is painted', { ...booster(), surface: 'glass' }, 'Booster "pad": "surface" does not belong here. Check the spelling. Possible are id, name, type, min, max, yaw, pitch, speed.'],
  ])('is refused when one %s', (_what, part, message) => {
    expect(problemsOf([part]).map((problem) => problem.message)).toEqual([message]);
  });

  it('proposes a time that is long enough', () => {
    for (const travel of [[0, 7000, 0], [123, 4567, -8910], [1, 0, 0]] as const) {
      expect(problemsOf([platform({ travel, seconds: leastSeconds(travel) })])).toEqual([]);
    }
  });

  it.each([['platforms', platform()], ['boosters', booster()]] as const)('has a limit for %s, because every tick looks at all of them', (list, part) => {
    const many = (count: number): MapPart[] => Array.from({ length: count }, (_, index) => ({ ...part, id: `it-${index}` }));
    expect(problemsOf(many(LIMITS[list]))).toEqual([]);
    expect(problemsOf(many(LIMITS[list] + 1))).toEqual([{ path: 'parts', message: `Map: there are too many ${list}. It has ${LIMITS[list] + 1}, and a map can have ${LIMITS[list]}.` }]);
  });
});

const hashOf = (...parts: readonly MapPart[]): string => mapHash(layMap(moverMap(parts)));

describe('the hash', () => {
  const PLATFORM = platform({ wait: 1, offset: 0.5 });
  const BOOSTER = booster({ pitch: 30 });
  const HASH = hashOf(PLATFORM, BOOSTER);

  it('says nothing about them for a map without any, so old maps keep theirs', () => {
    const old = [...FIXTURE_TEXTS].filter(([, text]) => !/"type": "(platform|booster)"/.test(text));
    expect(old.length).toBeGreaterThanOrEqual(12);
    for (const [id, text] of old) expect(hashInput(layMap(mustRead(text), id)), id).not.toMatch(/mover|platform|booster/);
  });

  it.each<[string, readonly MapPart[]]>([
    ['the way', [{ ...PLATFORM, travel: [0, 129, 0] }, BOOSTER]],
    ['the time', [{ ...PLATFORM, seconds: 2.01 }, BOOSTER]],
    ['the wait', [{ ...PLATFORM, wait: 1.01 }, BOOSTER]],
    ['the offset', [{ ...PLATFORM, offset: 0.51 }, BOOSTER]],
    ['the size', [{ ...PLATFORM, max: [65, 16, -72] }, BOOSTER]],
    ['the push', [PLATFORM, { ...BOOSTER, speed: 601 }]],
    ['where it pushes', [PLATFORM, { ...BOOSTER, pitch: 31 }]],
    ['where the booster is', [PLATFORM, { ...BOOSTER, max: [65, 8, -72] }]],
    ['one less', [PLATFORM]],
  ])('changes with %s', (_what, parts) => {
    expect(hashOf(...parts)).not.toBe(HASH);
  });

  it('stays the same with other paint, and with numbers that are written out', () => {
    expect(hashOf({ ...PLATFORM, surface: 'glass', name: 'Lift' }, BOOSTER)).toBe(HASH);
    expect(hashOf(platform({ wait: 0, offset: 0, yaw: 0 }))).toBe(hashOf(platform()));
  });
});

describe('a warning', () => {
  const WALL: MapPart = { id: 'wall', type: 'block', min: [-300, 100, -300], max: [300, 200, -20] };

  it('comes for nothing that is fine', () => {
    expect(warningsOf([platform(), booster({ min: [200, 0, 0], max: [300, 8, 100] })])).toEqual([]);
    // It lies on the floor and stops right under a ceiling.
    expect(warningsOf([WALL, platform({ travel: [0, 84, 0] })])).toEqual([]);
  });

  it.each<[string, readonly MapPart[], RegExp]>([
    ['goes nowhere', [platform({ travel: [0, 0.5, 0] })], /goes nowhere/],
    ['is hard to get on', [platform({ travel: [0, 0, -1500], seconds: 1 })], /goes 1500 units a second/],
    ['begins in a wall', [WALL, platform({ min: [-64, 90, -200], max: [64, 106, -72], travel: [0, 300, 0] })], /begins inside something solid/],
    ['ends in a wall', [WALL, platform({ travel: [0, 100, 0] })], /ends inside something solid/],
    ['comes through the spawn', [platform({ min: [-64, 10, -200], max: [64, 26, -72], travel: [0, 0, 300] })], /comes through the spawn/],
  ])('says that a platform %s', (_what, parts, words) => {
    expect(warningsOf(parts)).toEqual([expect.stringMatching(words)]);
  });

  it('says that whoever rides a platform down falls', () => {
    const down = platform({ min: [3000, 0, 0], max: [3100, 16, 100], travel: [0, -400, 0] });
    expect(warningsOf([down], { killY: -300 })).toEqual([expect.stringContaining('under the height at which a player has fallen')]);
    expect(warningsOf([down], { killY: -390 })).toEqual([]);
  });

  it('comes for no spawn on a platform that is there at the start', () => {
    const spawn = { at: [0, 116, -136], yaw: 0 } as const;
    const high = platform({ min: [-64, 100, -200], max: [64, 116, -72] });
    expect(warningsOf([high], { spawn })).toEqual([]);
    expect(warningsOf([{ ...high, offset: 1 }], { spawn })).toEqual([expect.stringContaining('the spawn is in the air')]);
  });

  it.each<[string, readonly MapPart[], Partial<MapFile>, RegExp]>([
    ['can not be reached', [WALL, booster({ min: [-100, 110, -200], max: [100, 190, -100] })], {}, /nobody can get into this booster/],
    ['does not lift', [booster({ speed: 100 })], {}, /too weak to lift/],
    ['only helps who jumps', [booster({ pitch: 0 })], { movement: 'kzt' }, /only helps who jumps/],
  ])('says that a booster %s', (_what, parts, more, words) => {
    expect(warningsOf(parts, more)).toEqual([expect.stringMatching(words)]);
  });

  it('comes for no flat booster where runners are free, or in the air', () => {
    expect(warningsOf([booster({ pitch: 0 })])).toEqual([]);
    expect(warningsOf([booster({ pitch: 0, min: [0, 200, -400], max: [90, 300, -300] })], { movement: 'kzt' })).toEqual([]);
  });

  it('comes for two in the same place that move alike', () => {
    expect(warningsOf([platform(), { ...platform(), id: 'other' }])).toEqual([expect.stringContaining('exactly the same place')]);
    expect(warningsOf([platform(), { ...platform({ offset: 1 }), id: 'other' }])).toEqual([]);
  });
});
