import { describe, expect, it } from 'vitest';
import { HUB_ID } from '../room/room.config';
import { leastRampLength } from '../room/ramp';
import { mapWith } from '../testing/map-files';
import { layMap } from './lay-map';
import { layPart } from './lay-part';
import { LIMITS } from './map-file.config';
import type { Problem } from './map-file.types';
import { isMapId, readMap } from './read-map';
import { writeMap } from './write-map';

type Raw = Record<string, unknown>;

/** What is said about a text that is no map. */
function complaints(text: string): readonly Problem[] {
  const reading = readMap(text);
  return reading.ok ? [] : reading.problems;
}

const about = (map: unknown): readonly Problem[] => complaints(JSON.stringify(map));
const top = (change: Raw): readonly Problem[] => about({ ...mapWith(), ...change });
const part = (change: Raw): readonly Problem[] => about({ ...mapWith(), parts: [{ id: 'it', ...change }] });
const zone = (change: Raw): readonly Problem[] => about({ ...mapWith(), zones: [{ id: 'it', min: [0, 0, 0], max: [9, 9, 9], ...change }] });
const sign = (change: Raw): readonly Problem[] => about({ ...mapWith(), signs: [{ id: 'it', text: 'Hi', at: [0, 0, 0], on: 'floor', ...change }] });

const BLOCK = { type: 'block', min: [0, 0, 0], max: [9, 9, 9] };
const RAMP = { type: 'ramp', at: [0, 0, 0], face: 'left', length: 900, fall: 0.1, width: 200, steepness: 1.25 };
const COLUMN = { type: 'column', at: [0, 0, 0], radius: 9, height: 9, sides: 8 };
const WINDOW = { type: 'window', min: [0, 0, 0], max: [100, 80, 10] };
const CUBE = [[0, 0, 0], [9, 0, 0], [0, 9, 0], [9, 9, 0], [0, 0, 9], [9, 0, 9], [0, 9, 9], [9, 9, 9]];

describe('a file that is no map', () => {
  it.each([
    ['', 'It ends in the middle'],
    ['{ "version": 1,', 'It ends in the middle'],
    ['{\n  "version": 1,\n  "title": Hop\n}', 'line 3, character 12.'],
    ['{ "version": 1, }', 'line 1, character 17.'],
    ['[]', 'The file is not a map.'],
    ['null', 'The file is not a map.'],
    [`"${'x'.repeat(LIMITS.file)}"`, `It has ${LIMITS.file + 2} bytes`],
    [`"${'\u20AC'.repeat(LIMITS.file / 2)}"`, `It has ${(LIMITS.file / 2) * 3 + 2} bytes`],
  ])('%# says what is wrong', (text, words) => {
    const [problem, ...others] = complaints(text);
    expect(problem?.message).toContain(words);
    expect(problem?.path).toBe('');
    expect(others).toEqual([]);
  });

  it('is forgiven a byte order mark', () => {
    expect(readMap(`\uFEFF${writeMap(mapWith())}`).ok).toBe(true);
  });

  it('is told apart from one of a newer version', () => {
    expect(top({ version: 2, parts: 'something new' })).toEqual([
      { path: 'version', message: expect.stringContaining('Update cs-movement-course') as unknown },
    ]);
  });
});

/** The whole of what is said, for one mistake each. */
const MISTAKES: readonly (readonly [problems: readonly Problem[], path: string, message: string])[] = [
  [top({ version: 0 }), 'version', 'Map: version has to be 1. It is 0.'],
  [top({ title: '' }), 'title', 'Map: title has to be at least one character long. It is "".'],
  [top({ title: undefined }), 'title', 'Map: title is missing. It has to be text in quotes.'],
  [top({ mode: 'climb' }), 'mode', 'Map: mode has to be bhop, surf or kz. It is "climb".'],
  [top({ movement: 'fast' }), 'movement', 'Map: movement has to be the name of a preset (bhop, surf, kz, kzt, skz, vnl, stock or ksf) or a group of settings in { }. It is "fast".'],
  [top({ prespeed: 0 }), 'prespeed', 'Map: prespeed has to be at least 1. It is 0.'],
  [top({ checkpoints: 'yes' }), 'checkpoints', 'Map: checkpoints has to be true or false. It is "yes".'],
  [top({ spawn: { at: [0, 0, 0] } }), 'spawn.yaw', 'Map: spawn yaw is missing. It has to be a number.'],
  [top({ parts: {} }), 'parts', 'Map: parts has to be a list in [ ]. It is an object.'],
  [top({ gravity: 100 }), 'gravity', 'Map: "gravity" does not belong here. Check the spelling. Possible are version, title, mode, author, movement, tickRate, prespeed, checkpoints, spawn, killY, fallsBelow, parts, zones, signs.'],
  [part({ ...RAMP, width: -20 }), 'parts[0].width', 'Ramp "it": width has to be more than 0. It is -20.'],
  [part({ ...RAMP, name: 'Entry', width: '20' }), 'parts[0].width', 'Ramp "it" (Entry): width has to be a number. It is "20".'],
  [part({ ...RAMP, face: 'up' }), 'parts[0].face', 'Ramp "it": face has to be left or right. It is "up".'],
  [part({ ...RAMP, at: [0, 0] }), 'parts[0].at', 'Ramp "it": at has to be a list of 3 numbers. It is a list of 2.'],
  [part({ ...COLUMN, sides: 2 }), 'parts[0].sides', 'Column "it": sides has to be at least 3. It is 2.'],
  [part({ ...COLUMN, sides: 4.5 }), 'parts[0].sides', 'Column "it": sides has to be a whole number. It is 4.5.'],
  [part({ ...BLOCK, colour: 'red' }), 'parts[0].colour', 'Block "it": "colour" does not belong here. Check the spelling. Possible are id, name, type, min, max, yaw, surface.'],
  [part({ ...BLOCK, surface: 'lava' }), 'parts[0].surface', 'Block "it": surface has to be block, floor, wall, start, goal or glass. It is "lava".'],
  [part({ ...BLOCK, max: [9, 70_000, 9] }), 'parts[0].max[1]', 'Block "it": max y has to be at most 65536. It is 70000.'],
  [part({ ...BLOCK, max: [9, -1, 9] }), 'parts[0].max[1]', 'Block "it": max y has to be more than min y. They are -1 and 0.'],
  [part({ ...BLOCK, max: [9, 9, 0.001] }), 'parts[0].max[2]', 'Block "it": it is too thin along z. There have to be at least 0.01 units between min z and max z.'],
  [part({ ...BLOCK, type: 'wedge', rise: 'north', low: 9 }), 'parts[0].low', 'Wedge "it": low has to be less than the full height, which is 9. It is 9. For a flat top, make it a block.'],
  [part({ type: 'pyramid' }), 'parts[0].type', 'Part "it": type has to be block, wedge, hull, column, stairs, window, ramp, ladder, water, platform or booster. It is "pyramid".'],
  [part({ ...BLOCK, id: 'My Block' }), 'parts[0].id', 'Block "My Block": id has to be made of lower case letters, digits and hyphens. It is "My Block".'],
  [part({ ...BLOCK, id: '' }), 'parts[0].id', 'Part 1: id has to be at least one character long. It is "".'],
  [part({ ...BLOCK, type: 'wedge', rise: 'north', low: 0.001 }), 'parts[0].low', 'Wedge "it": low has to be 0 or at least 0.01. It is 0.001.'],
  [part({ ...BLOCK, type: 'stairs', max: [9, 0.1, 9], rise: 'north', steps: 20 }), 'parts[0].steps', 'Stairs "it": it has too many steps for its size. Every step has to be at least 0.01 high and deep, so it can have 10. It has 20.'],
  [part({ ...BLOCK, type: 'stairs', max: [9, 9, 0.015], rise: 'south', steps: 2 }), 'parts[0].steps', 'Stairs "it": it is too small for stairs. Every step has to be at least 0.01 high and deep. Make it larger, or make it a block.'],
  [part({ ...RAMP, length: 300, turn: -180, back: 200 }), 'parts[0].length', 'Ramp "it": the bend is too tight for a length of 300. On the inside of the bend the solid reaches 200 from the ridge, which is past the middle of the bend. Make length at least 629.04, or turn at least -85.73.'],
  [part({ ...RAMP, length: 0.1, fallAtEnd: 1.1 }), 'parts[0].length', 'Ramp "it": it is too short for the 20 pieces it is cut into. Each has to be at least 0.01 long. Make length at least 0.2.'],
  [part({ ...WINDOW, hole: { min: [0.005, 10], max: [60, 50] } }), 'parts[0].hole.min[0]', 'Window "it": the hole leaves a strip of wall that is only 0.005 thick at its min across. Make the strip at least 0.01, or set hole min across to 0 for a hole that reaches the edge.'],
  [part({ ...WINDOW, hole: { min: [20, 10], max: [60, 79.9921875] } }), 'parts[0].hole.max[1]', 'Window "it": the hole leaves a strip of wall that is only 0.0078125 thick at its max up. Make the strip at least 0.01, or set hole max up to 80 for a hole that reaches the edge.'],
  [part({ ...WINDOW, hole: { min: [20, 10], max: [120, 50] } }), 'parts[0].hole.max[0]', 'Window "it": the hole goes past the edge of the wall. The wall goes from 0 to 100 across, and the hole from 20 to 120.'],
  [part({ ...WINDOW, hole: { min: [20, 10], max: [50, 10] } }), 'parts[0].hole.max[1]', 'Window "it": the hole has no size up. Its max has to be more than its min. They are 10 and 10.'],
  [part({ ...WINDOW, hole: { min: [0, 0], max: [100, 80] } }), 'parts[0].hole', 'Window "it": the hole is as large as the wall, so nothing is left of it. Make the hole smaller or delete the window.'],
  [part({ type: 'hull', points: CUBE.slice(0, 3) }), 'parts[0].points', 'Hull "it": points has to be a list of at least 4. It is a list of 3.'],
  [part({ type: 'hull', points: CUBE.slice(0, 4) }), 'parts[0].points', 'Hull "it": all corners lie in one plane, so there is nothing solid. Move one of them out of it.'],
  [part({ type: 'hull', points: [...CUBE, [4, 4, 4]] }), 'parts[0].points[8]', 'Hull "it": corner 9 is not at the outside of the shape, so it would vanish. Move it out or delete it.'],
  [part({ type: 'hull', points: [...CUBE, [9, 9, 9]] }), 'parts[0].points[8]', 'Hull "it": corner 9 is in the same place as corner 8. Move one or delete it.'],
  [part({ ...RAMP, length: 65_536, at: [0, 0, -9000] }), 'parts[0]', 'Ramp "it": it reaches too far out. Everything has to stay within 65536 units of the middle of the map.'],
  [zone({ type: 'end' }), 'zones[0].type', 'Zone "it": type has to be start, stage, finish or reset. It is "end".'],
  [zone({ type: 'stage' }), 'zones[0].spawn', 'Stage zone "it": spawn is missing. It has to be a group in { }.'],
  [zone({ type: 'reset', max: [9, 0, 9] }), 'zones[0].max[1]', 'Reset zone "it": max y has to be more than min y. They are 0 and 0.'],
  [sign({ on: 'roof' }), 'signs[0].on', 'Sign "it": on has to be floor or wall. It is "roof".'],
  [sign({ text: 'x'.repeat(201) }), 'signs[0].text', `Sign "it": text has to be at most 200 characters long. It is "${'x'.repeat(40)}...".`],
];

describe('a mistake', () => {
  it.each(MISTAKES)('%# is told in plain words, with its place', (problems, path, message) => {
    expect(problems.map((problem) => ({ path: problem.path, message: problem.message }))).toEqual([{ path, message }]);
    if (path.includes('[') && !message.startsWith('Part 1')) expect(problems[0]?.partId).toBeDefined();
  });

  it('in own movement settings names the setting', () => {
    const [problem] = top({ movement: { airAccelerate: 'lots', autobhop: true, bhopSpeedClamp: false, prestrafe: 'off', stamina: false } });
    expect(problem).toEqual({ path: 'movement.airAccelerate', message: 'Map: movement airAccelerate has to be a number. It is "lots".' });
  });

  it('is told together with all others', () => {
    const problems = about({
      ...mapWith(),
      title: 5,
      parts: [{ id: 'a', ...RAMP, width: 0 }, { id: 'a', ...BLOCK, max: [0, 0, 9] }],
      zones: [{ id: 'a', type: 'start', min: [0, 0, 0], max: [9, 9, 9], extra: 1 }],
    });
    expect(problems.map(({ path }) => path).toSorted()).toEqual(
      ['title', 'parts[0].width', 'parts[1].max[0]', 'parts[1].max[1]', 'zones[0].extra', 'parts[1].id', 'zones[0].id'].toSorted(),
    );
    expect(problems.find(({ path }) => path === 'zones[0].id')?.message).toBe('Start zone "a": the id "a" is taken by Ramp "a". Give one of them another.');
  });

  it('never shows words of the library underneath', () => {
    const odd: readonly unknown[] = [null, true, 1e99, 'x', [], {}, [1, 'a'], -1];
    const keys = ['version', 'title', 'mode', 'movement', 'prespeed', 'spawn', 'killY', 'parts', 'zones', 'signs'];
    const inner = ['id', 'type', 'at', 'face', 'length', 'turn', 'surface', 'name'];
    const all = [
      ...keys.flatMap((key) => odd.flatMap((value) => top({ [key]: value }))),
      ...inner.flatMap((key) => odd.flatMap((value) => part({ ...RAMP, [key]: value }))),
      ...odd.flatMap((value) => about({ ...mapWith(), parts: [value], zones: [value], signs: [value] })),
      ...odd.flatMap((value) => part({ type: 'hull', points: [value, value, value, value] })),
    ];
    expect(all.length).toBeGreaterThan(100);
    for (const { message } of all) expect(message).toMatch(/^(Map|(\w+( zone)?) ("|\d)|This map was made).*\.$/s);
    expect(all.filter(({ message }) => /invalid|expected|received|undefined|NaN|is not right/i.test(message))).toEqual([]);
  });
});

describe('a ramp around a tight bend', () => {
  const BEND = { ...RAMP, turn: 180 };

  it('can be read with the length that is proposed, and not with a little less', () => {
    const least = leastRampLength({ face: 'left', fall: 0.1, width: 200, steepness: 1.25, turn: 180 });
    expect(part({ ...BEND, length: least })).toEqual([]);
    expect(part({ ...BEND, length: least - 0.1 })[0]?.message).toContain(`Make length at least ${least}`);
  });

  it('is only told to bend less when no length would do', () => {
    const [found] = part({ ...BEND, turn: 3600, width: 60_000 });
    expect(found?.message).toMatch(/Make turn at most [\d.]+\.$/);
  });
});

describe('numbers at the edge of what can be laid out', () => {
  it.each([1e-320, -1e-320, 1e-200, 1e-9])('a turn of %d is none', (turn) => {
    const reading = readMap(writeMap(mapWith({ parts: [{ id: 'it', ...RAMP, face: 'left', type: 'ramp', at: [0, -500, 0], turn }] })));
    if (!reading.ok) throw new Error(reading.problems[0]?.message);
    expect(reading.warnings).toEqual([]);
    const straight = layMap(mapWith({ parts: [{ id: 'it', ...RAMP, face: 'left', type: 'ramp', at: [0, -500, 0] }] }));
    expect(layMap(reading.map).solids).toEqual(straight.solids);
  });

  it('a window that misses its edge by the last digits reaches it', () => {
    // 100.3 - 0.1 is a little less than 100.2.
    for (const hole of [{ min: [0, 10], max: [100.2, 50] }, { min: [1e-14, 10], max: [50, 50] }, { min: [20, -1e-14], max: [50, 50] }] as const) {
      const window = { id: 'it', type: 'window', min: [0.1, 0, 0], max: [100.3, 80, 10], hole } as const;
      expect(part(window)).toEqual([]);
      for (const { brush } of layPart(window).solids) expect(brush.max.x - brush.min.x).toBeGreaterThan(1);
    }
  });

  it('a part that can not be laid out is an error and never a map', () => {
    const sizes = [0.01, 0.0101, 1, 65_536];
    for (const length of sizes) for (const width of sizes) for (const steepness of [0.01, 100]) for (const fall of [-10, 0, 10]) for (const back of [0, 1e-9, 65_536]) {
      const reading = readMap(JSON.stringify({ ...mapWith(), parts: [{ id: 'it', ...RAMP, length, width, steepness, fall, back, fallAtEnd: 0, turn: 3 }] }));
      if (!reading.ok) continue;
      for (const { brush } of layMap(reading.map).solids) expect(brush.planes.every(({ normal: { x, y, z }, dist }) => Number.isFinite(x + y + z + dist))).toBe(true);
    }
  });
});

const withRaw = (map: object, value: string): readonly Problem[] => complaints(JSON.stringify(map).replace('"RAW"', value));

describe('a file from a stranger', () => {
  const DEEP = 100_000;
  const deep = (open: string, close: string): string => `${open.repeat(DEEP)}1${close.repeat(DEEP)}`;

  it('may hold a list as deep as it likes, wherever it is', () => {
    const base = mapWith();
    for (const value of [deep('[', ']'), deep('{"a":', '}')]) {
      const kind = value.startsWith('[') ? 'a list of 1.' : 'an object.';
      for (const key of ['title', 'version', 'spawn', 'movement', 'killY', 'signs']) {
        expect(withRaw({ ...base, [key]: 'RAW' }, value).length, key).toBeGreaterThan(0);
      }
      expect(withRaw({ ...base, title: 'RAW' }, value)[0]?.message).toBe(`Map: title has to be text in quotes. It is ${kind}`);
      for (const key of ['type', 'id', 'name', 'extra', 'min', 'yaw']) {
        expect(withRaw({ ...base, parts: [{ id: 'it', ...BLOCK, [key]: 'RAW' }] }, value).length, key).toBeGreaterThan(0);
        expect(withRaw({ ...base, zones: [{ id: 'it', ...BLOCK, [key]: 'RAW' }] }, value).length, key).toBeGreaterThan(0);
        expect(withRaw({ ...base, signs: [{ id: 'it', [key]: 'RAW' }] }, value).length, key).toBeGreaterThan(0);
      }
    }
  });

  it('gets nothing raw into a message or a path', () => {
    const nasty = 'a\n::error::b\r\u001B[31m\u009B2J\u2028\u202E\uD800"\\';
    const long = nasty + 'x'.repeat(100_000);
    const found = [nasty, long].flatMap((text) => [
      ...top({ title: 5, mode: text, movement: text, [text]: 1, spawn: { [text]: 1 } }),
      ...part({ ...BLOCK, id: text, name: text, surface: text, [text]: 1 }),
      ...part({ ...BLOCK, type: text, name: text }),
      ...about({ ...mapWith(), parts: [{ ...BLOCK, id: text, type: text, name: text }, { ...BLOCK, id: text }], zones: [{ id: text, type: text, name: text }], signs: [{ id: text, type: text, on: text }] }),
      ...complaints(`{ ${JSON.stringify(text)}: 1, ${JSON.stringify(text)}: 2 }`),
    ]);
    expect(found.length).toBeGreaterThan(40);
    for (const { message, path, partId = '' } of found) {
      expect(`${message}${path}${partId}`).not.toMatch(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}\p{Cs}]/u);
      expect(message.length + path.length + partId.length).toBeLessThan(1200);
    }
  });

  it('gets nothing raw into a warning', () => {
    const block = { type: 'block', min: [0, 0, -900], max: [9, 9, -800], name: 'x\n::error::y' } as const;
    const reading = readMap(writeMap(mapWith({ parts: [{ id: 'a', ...block }, { id: 'b', ...block }] })));
    expect(reading.ok && reading.warnings.map(({ message }) => message)).toEqual([
      'Block "b" (x\\u000a::error::y): it is in exactly the same place as Block "a" (x\\u000a::error::y). One of them can go.',
    ]);
  });

  it('is told about every key that is written twice, with its line', () => {
    const text = '{\n  "version": 1,\n  "title": "One",\n  "title": "Two",\n  "parts": [\n    { "id": "a", "id": "b" }\n  ]\n}';
    expect(complaints(text)).toEqual([
      { path: '', message: 'The key "title" is written again on line 4, in the same { }. Delete one of the two.' },
      { path: '', message: 'The key "id" is written again on line 6, in the same { }. Delete one of the two.' },
    ]);
  });
});

it('is told about any number of mistakes', () => {
  const COUNT = 150_000;
  const keys = (nameOf: (index: number) => string): string => `{${Array.from({ length: COUNT }, (_, index) => `"${nameOf(index)}":1`).join()}}`;
  expect(complaints(keys(() => 'a')).length).toBe(COUNT - 1);
  expect(complaints(keys((index) => `${index}`)).length).toBeGreaterThan(COUNT);
});

describe('limits', () => {
  it.each([['parts', LIMITS.parts], ['zones', LIMITS.zones], ['signs', LIMITS.signs]] as const)('stop too many %s before looking at them', (list, most) => {
    expect(top({ [list]: Array.from({ length: most + 1 }, () => 0) })).toEqual([
      { path: list, message: `Map: there are too many ${list}. It has ${most + 1}, and a map can have ${most}.` },
    ]);
  });

  it('stop too many solids before laying them out', () => {
    const bend = { ...RAMP, length: 30_000, turn: 3600 };
    const [problem, ...others] = top({ parts: Array.from({ length: 200 }, (_, index) => ({ id: `r-${index}`, ...bend })) });
    expect(problem?.message).toContain('it is made of too many pieces');
    expect(others).toEqual([]);
  });
});

it('knows which ids a map may have', () => {
  expect(['bhop', 'surf-2'].every(isMapId)).toBe(true);
  expect(['', 'Bhop', 'a b', 'a/b', 'a.json', HUB_ID, 'x'.repeat(65)].some(isMapId)).toBe(false);
});
