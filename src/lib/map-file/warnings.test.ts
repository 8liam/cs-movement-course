import { describe, expect, it } from 'vitest';
import { mapWith } from '../testing/map-files';
import { layMap } from './lay-map';
import { WARNING_LIMITS } from './map-file.config';
import type { MapFile, MapPart, MapZone, Problem } from './map-file.types';
import { readMap } from './read-map';
import { warningsOf } from './warnings';
import { writeMap } from './write-map';

function warnings(map: MapFile): readonly Problem[] {
  const reading = readMap(writeMap(map));
  if (!reading.ok) throw new Error(reading.problems[0]?.message);
  return reading.warnings;
}

const RAMP = { type: 'ramp', at: [0, -100, -600], face: 'left', length: 900, fall: 0.1, width: 200, steepness: 1.25 } as const;
const AWAY = { min: [0, 0, -900], max: [100, 100, -800] } as const;
const withPart = (...parts: readonly MapPart[]): readonly Problem[] => warnings(mapWith({ parts }));
const withZone = (zone: MapZone, more: Parameters<typeof mapWith>[0] = {}): readonly Problem[] => warnings(mapWith({ ...more, zones: [zone] }));
const BASE = mapWith();

const stageAt = (id: string, more: object): MapZone => ({ id, type: 'stage', min: [0, 0, 0], max: [9, 90, 9], spawn: { at: [0, 0, 0], yaw: 0 }, ...more });
const blocked = (map: MapFile): (string | undefined)[] => warnings(map).filter(({ message }) => message.includes('nobody can get into')).map(({ partId }) => partId);
const lowMap = (more: Parameters<typeof mapWith>[0]): MapFile => mapWith({ killY: -300, ...more });

it('has nothing to say about a good map', () => {
  expect(warnings(BASE)).toEqual([]);
});

it('goes by the size of the player', () => {
  // Room for 62 units and not for 72.
  const parts = [{ id: 'roof', type: 'block', min: [-256, 66, -60], max: [256, 80, 256] }] as const;
  expect(warnings(mapWith({ parts })).map(({ path }) => path)).toEqual(['spawn']);
  expect(warnings(mapWith({ parts, movement: 'ksf' }))).toEqual([]);
});

describe('a bend', () => {
  it.each([['left', 20, 1], ['left', -20, 0], ['right', -20, 1], ['right', 20, 0]] as const)('with a face on the %s and a turn of %i gives %i', (face, turn, count) => {
    const found = withPart({ id: 'it', ...RAMP, face, turn });
    expect(found.length).toBe(count);
    if (count === 1) expect(found[0]).toMatchObject({ partId: 'it', path: 'parts[1].turn' });
  });
});

describe('a face that is neither ground nor ramp', () => {
  it.each([[0.9, 0], [1, 0], [1.01, 1], [1.05, 1], [1.1, 1], [1.11, 0], [1.25, 0]])('at a steepness of %d gives %i', (steepness, count) => {
    expect(withPart({ id: 'it', ...RAMP, fall: 0, steepness }).length).toBe(count);
    expect(withPart({ id: 'it', type: 'wedge', min: [0, 0, -900], max: [100, 100 * steepness, -800], rise: 'west' }).length).toBe(count);
  });
});

describe('a spawn', () => {
  it.each([
    [[0, -8, 0], 'no room to stand'],
    [[0, 40, 0], 'in the air'],
    [[0, -5000, 0], 'under the height'],
  ] as const)('at %j gives a warning', (at, words) => {
    const spawn = { at, yaw: 0 };
    expect(warnings({ ...BASE, killY: -300, spawn })).toEqual([{ path: 'spawn', message: expect.stringContaining(words) as unknown }]);
    const [found] = withZone({ id: 'mid', type: 'stage', min: [0, 0, 0], max: [9, 9, 9], spawn }, { killY: -300 });
    expect(found).toMatchObject({ partId: 'mid', path: 'zones[1].spawn' });
    expect(found?.message).toContain(words);
  });

  it('on a slope that is too steep is in the air, and in water it is fine', () => {
    const wedge = { id: 'slope', type: 'wedge', min: [0, 0, -900], max: [200, 300, -700], rise: 'west' } as const;
    expect(warnings({ ...mapWith({ parts: [wedge] }), spawn: { at: [100, 176, -800], yaw: 0 } }).length).toBe(1);
    const pool = { id: 'pool', type: 'water', min: [0, 0, -900], max: [200, 300, -700] } as const;
    expect(warnings({ ...mapWith({ parts: [pool] }), spawn: { at: [100, 100, -800], yaw: 0 } })).toEqual([]);
  });
});

it('says when there is no start and no finish', () => {
  expect(warnings({ ...BASE, zones: [] }).map(({ message }) => message)).toEqual([
    'Map: there is no start zone, so the clock never runs.',
    'Map: there is no finish zone, so nobody can complete the map.',
  ]);
});

describe('a zone nobody can be in', () => {
  const box = { min: [20, 20, -880], max: [80, 80, -820] } as const;

  it('is inside a solid', () => {
    const found = withZone({ id: 'it', type: 'reset', ...box }, { parts: [{ id: 'rock', type: 'block', min: [-20, -20, -920], max: [120, 120, -780] }] });
    expect(found).toEqual([{ partId: 'it', path: 'zones[1]', message: expect.stringContaining('nobody can get into this zone') as unknown }]);
  });

  it('is under the height of a fall', () => {
    expect(withZone({ id: 'it', type: 'reset', min: [0, -900, 0], max: [9, -800, 9] }, { killY: -300 }).length).toBe(1);
  });

  it('may be under `killY` as long as its stage has not fallen there yet', () => {
    const deep = { min: [0, -900, 0], max: [9, -800, 9] } as const;
    // Before the first stage a player falls at `fallsBelow`.
    expect(blocked(lowMap({ fallsBelow: -2000, zones: [stageAt('one', deep)] }))).toEqual([]);
    expect(blocked(lowMap({ zones: [stageAt('one', deep)] }))).toEqual(['one']);
    // The second counts while the first is played.
    expect(blocked(lowMap({ zones: [stageAt('one', { fallsBelow: -2000 }), stageAt('two', deep)] }))).toEqual([]);
    expect(blocked(lowMap({ zones: [stageAt('one', {}), stageAt('two', { ...deep, fallsBelow: -2000 })] }))).toEqual(['two']);
    // The finish counts in the last, a reset in all of them.
    const map = lowMap({ zones: [stageAt('one', { fallsBelow: -2000 }), { id: 'trap', type: 'reset', ...deep }] });
    const low = map.zones.map((zone): MapZone => (zone.type === 'finish' ? { ...zone, ...deep } : zone));
    expect(blocked({ ...map, zones: low })).toEqual([]);
  });

  it('is not one with a small gap in it, or one that a player reaches from beside it', () => {
    // A slit 33 wide between two blocks, for someone who is 32 wide.
    const slit = [
      { id: 'a', type: 'block', min: [-1000, -20, -920], max: [213.5, 520, -780] },
      { id: 'b', type: 'block', min: [246.5, -20, -920], max: [900, 520, -780] },
    ] as const;
    expect(withZone({ id: 'it', type: 'reset', min: [-900, 0, -900], max: [800, 200, -800] }, { parts: slit })).toEqual([]);
    expect(withZone({ id: 'it', type: 'reset', ...box }, { parts: [{ id: 'rock', type: 'block', min: [30, 0, -870], max: [70, 200, -830] }] })).toEqual([]);
  });
});

describe('two parts in one place', () => {
  const block = { type: 'block', ...AWAY } as const;

  it('are named, whatever they are made from', () => {
    const wedge = { id: 'c', type: 'hull', points: [[0, 0, -900], [100, 0, -900], [0, 100, -900], [100, 100, -900], [0, 0, -800], [100, 0, -800], [0, 100, -800], [100, 100, -800]] } as const;
    const found = withPart({ id: 'a', ...block }, { id: 'b', name: 'Copy', ...block, yaw: 180 }, wedge);
    expect(found).toEqual([
      { partId: 'b', path: 'parts[2]', message: 'Block "b" (Copy): it is in exactly the same place as Block "a". One of them can go.' },
      { partId: 'c', path: 'parts[3]', message: 'Hull "c": it is in exactly the same place as Block "a". One of them can go.' },
    ]);
  });

  it('are fine when one is a little to the side', () => {
    expect(withPart({ id: 'a', ...block }, { id: 'b', type: 'block', min: AWAY.min, max: [100, 100.0001, -800] })).toEqual([]);
    expect(withPart({ id: 'a', ...block }, { id: 'b', ...block, yaw: 0.0001 })).toEqual([]);
  });

  it('are fine when only their bounds are the same', () => {
    expect(withPart({ id: 'a', ...block }, { id: 'b', type: 'wedge', ...AWAY, rise: 'north', low: 50 })).toEqual([]);
  });
});

it('stops looking in a map that takes too long, and says so', () => {
  // Every zone is inside a block, with a hundred edges on each axis around it.
  const parts = Array.from({ length: 60 }, (_, index): MapPart => ({ id: `p-${index}`, type: 'block', min: [index, index, -900 + index], max: [400 + index, 400 + index, -500 + index] }));
  const zones = Array.from({ length: 40 }, (_, index): MapZone => ({ id: `z-${index}`, type: 'reset', min: [100, 100, -800], max: [440, 440, -480] }));
  const map = mapWith({ parts, zones });
  const room = layMap(map);
  let tried = 0;
  const isPositionFree = room.world.isPositionFree.bind(room.world);
  room.world.isPositionFree = (...place) => {
    tried++;
    return isPositionFree(...place);
  };
  const found = warningsOf(map, room);
  expect(tried).toBeLessThanOrEqual(WARNING_LIMITS.positions);
  expect(found.at(-1)).toEqual({ path: 'zones', message: expect.stringMatching(/^Map: there is too much in it .* \d+ of its zones and spawns were not checked/) as unknown });
});
