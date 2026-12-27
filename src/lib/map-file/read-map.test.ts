import { describe, expect, it } from 'vitest';
import { HUB_ID } from '../room/room.config';
import { mapWith } from '../testing/map-files';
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
  [top({ movement: 'fast' }), 'movement', 'Map: movement has to be the name of a preset (bhop, surf, kz, kzt or stock) or a group of settings in { }. It is "fast".'],
  [top({ prespeed: 0 }), 'prespeed', 'Map: prespeed has to be at least 1. It is 0.'],
  [top({ checkpoints: 'yes' }), 'checkpoints', 'Map: checkpoints has to be true or false. It is "yes".'],
  [top({ spawn: { at: [0, 0, 0] } }), 'spawn.yaw', 'Map: spawn yaw is missing. It has to be a number.'],
  [top({ parts: {} }), 'parts', 'Map: parts has to be a list in [ ]. It is {}.'],
  [top({ gravity: 100 }), 'gravity', 'Map: "gravity" does not belong here. Check the spelling. Possible are version, title, mode, author, movement, prespeed, checkpoints, spawn, killY, fallsBelow, parts, zones, signs.'],
  [part({ ...RAMP, width: -20 }), 'parts[0].width', 'Ramp "it": width has to be more than 0. It is -20.'],
  [part({ ...RAMP, name: 'Entry', width: '20' }), 'parts[0].width', 'Ramp "it" (Entry): width has to be a number. It is "20".'],
  [part({ ...RAMP, face: 'up' }), 'parts[0].face', 'Ramp "it": face has to be left or right. It is "up".'],
  [part({ ...RAMP, at: [0, 0] }), 'parts[0].at', 'Ramp "it": at has to be a list of 3 numbers. It is [0,0].'],
  [part({ ...COLUMN, sides: 2 }), 'parts[0].sides', 'Column "it": sides has to be at least 3. It is 2.'],
  [part({ ...COLUMN, sides: 4.5 }), 'parts[0].sides', 'Column "it": sides has to be a whole number. It is 4.5.'],
  [part({ ...BLOCK, colour: 'red' }), 'parts[0].colour', 'Block "it": "colour" does not belong here. Check the spelling. Possible are id, name, type, min, max, yaw, surface.'],
  [part({ ...BLOCK, surface: 'lava' }), 'parts[0].surface', 'Block "it": surface has to be block, floor, wall, start, goal or glass. It is "lava".'],
  [part({ ...BLOCK, max: [9, 70_000, 9] }), 'parts[0].max[1]', 'Block "it": max y has to be at most 65536. It is 70000.'],
  [part({ ...BLOCK, max: [9, -1, 9] }), 'parts[0].max[1]', 'Block "it": max y has to be more than min y. They are -1 and 0.'],
  [part({ ...BLOCK, max: [9, 9, 0.001] }), 'parts[0].max[2]', 'Block "it": it is too thin along z. There have to be at least 0.01 units between min z and max z.'],
  [part({ ...BLOCK, type: 'wedge', rise: 'north', low: 9 }), 'parts[0].low', 'Wedge "it": low has to be less than the full height, which is 9. It is 9. For a flat top, make it a block.'],
  [part({ type: 'pyramid' }), 'parts[0].type', 'Part "it": type has to be block, wedge, hull, column, stairs, window, ramp, ladder or water. It is "pyramid".'],
  [part({ ...BLOCK, id: 'My Block' }), 'parts[0].id', 'Block "My Block": id has to be made of lower case letters, digits and hyphens. It is "My Block".'],
  [part({ ...BLOCK, id: '' }), 'parts[0].id', 'Part 1: id has to be at least one character long. It is "".'],
  [part({ ...WINDOW, hole: { min: [20, 10], max: [120, 50] } }), 'parts[0].hole.max[0]', 'Window "it": the hole goes past the edge of the wall. The wall goes from 0 to 100 across, and the hole from 20 to 120.'],
  [part({ ...WINDOW, hole: { min: [20, 10], max: [50, 10] } }), 'parts[0].hole.max[1]', 'Window "it": the hole has no size up. Its max has to be more than its min. They are 10 and 10.'],
  [part({ ...WINDOW, hole: { min: [0, 0], max: [100, 80] } }), 'parts[0].hole', 'Window "it": the hole is as large as the wall, so nothing is left of it. Make the hole smaller or delete the window.'],
  [part({ type: 'hull', points: CUBE.slice(0, 3) }), 'parts[0].points', 'Hull "it": points has to be a list of at least 4. It is [[0,0,0],[9,0,0],[0,9,0]].'],
  [part({ type: 'hull', points: CUBE.slice(0, 4) }), 'parts[0].points', 'Hull "it": all corners lie in one plane, so there is nothing solid. Move one of them out of it.'],
  [part({ type: 'hull', points: [...CUBE, [4, 4, 4]] }), 'parts[0].points[8]', 'Hull "it": corner 9 is not at the outside of the shape, so it would vanish. Move it out or delete it.'],
  [part({ type: 'hull', points: [...CUBE, [9, 9, 9]] }), 'parts[0].points[8]', 'Hull "it": corner 9 is in the same place as corner 8. Move one or delete it.'],
  [part({ ...RAMP, length: 65_536, at: [0, 0, -9000] }), 'parts[0]', 'Ramp "it": it reaches too far out. Everything has to stay within 65536 units of the middle of the map.'],
  [zone({ type: 'end' }), 'zones[0].type', 'Zone "it": type has to be start, stage, finish or reset. It is "end".'],
  [zone({ type: 'stage' }), 'zones[0].spawn', 'Stage zone "it": spawn is missing. It has to be a group in { }.'],
  [zone({ type: 'reset', max: [9, 0, 9] }), 'zones[0].max[1]', 'Reset zone "it": max y has to be more than min y. They are 0 and 0.'],
  [sign({ on: 'roof' }), 'signs[0].on', 'Sign "it": on has to be floor or wall. It is "roof".'],
  [sign({ text: 'x'.repeat(201) }), 'signs[0].text', `Sign "it": text has to be at most 200 characters long. It is "${'x'.repeat(39)}....`],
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

describe('limits', () => {
  it.each([['parts', LIMITS.parts], ['zones', LIMITS.zones], ['signs', LIMITS.signs]] as const)('stop too many %s before looking at them', (list, most) => {
    expect(top({ [list]: Array.from({ length: most + 1 }, () => 0) })).toEqual([
      { path: list, message: `Map: there are too many ${list}. It has ${most + 1}, and a map can have ${most}.` },
    ]);
  });

  it('stop too many solids before laying them out', () => {
    const bend = { ...RAMP, turn: 3600 };
    const [problem, ...others] = top({ parts: Array.from({ length: 200 }, (_, index) => ({ id: `r-${index}`, ...bend })) });
    expect(problem?.message).toContain('it is made of too many pieces');
    expect(others).toEqual([]);
  });
});

it('knows which ids a map may have', () => {
  expect(['bhop', 'surf-2'].every(isMapId)).toBe(true);
  expect(['', 'Bhop', 'a b', 'a/b', 'a.json', HUB_ID, 'x'.repeat(65)].some(isMapId)).toBe(false);
});
