import { describe, expect, it } from 'vitest';
import { emptyMap } from '../map-file/empty-map';
import { roomOf } from '../map-file/lay-map';
import type { MapFile } from '../map-file/map-file.types';
import { roomSandbox } from '../testing/room-sandbox';
import { TEST_DT } from '../testing/testing.config';
import { isCovered } from './pick';
import { moveStage, spawnFor, stageOf, stagesOf } from './stages';
import { moveThing } from './move-thing';
import { nameOf, pickThings, spawnKey, thingsOf, withThings } from './things';
import { addZone, boxOverFloor, boxStanding } from './zone-box';

const FLOOR = { min: [0, -16, 0], max: [128, 0, 128] } as const;

function stage(id: string): MapFile['zones'][number] {
  return { id, type: 'stage', min: [-64, 0, -376], max: [64, 96, -248], spawn: { at: [0, 0, -300], yaw: 0 } };
}

/** A map with stages a, b and c, and another zone between the first two. */
function staged(): MapFile {
  const map = emptyMap('bhop');
  return { ...map, zones: [stage('a'), ...map.zones, stage('b'), stage('c')] };
}

describe('stages', () => {
  it('are numbered from 2 on, and go by that number', () => {
    const map = staged();
    expect(stagesOf(map).map(({ number, zone }) => [number, zone.id])).toEqual([[2, 'a'], [3, 'b'], [4, 'c']]);
    const things = thingsOf(map);
    const names = ['b', spawnKey('b'), spawnKey()].map((key) => things.get(key)).flatMap((thing) => (thing === undefined ? [] : [nameOf(thing)]));
    expect(names).toEqual(['Stage 3', 'Spawn of stage 3', 'Spawn']);
  });

  it('take their spawn along when they move, once, also when both are selected', () => {
    const map = staged();
    const moved = (keys: readonly string[]): MapFile => withThings(map, pickThings(map, keys).map((thing) => moveThing(thing, [8, 0, 16])));
    const whole = { min: [-56, 0, -360], max: [72, 96, -232], spawn: { at: [8, 0, -284] } };
    expect(moved(['b']).zones.find(({ id }) => id === 'b')).toMatchObject(whole);
    expect(moved(['b', spawnKey('b')]).zones.find(({ id }) => id === 'b')).toMatchObject(whole);
    expect(moved([spawnKey('b')]).zones.find(({ id }) => id === 'b')).toMatchObject({ min: [-64, 0, -376], spawn: { at: [8, 0, -284] } });
  });

  it('change places with each other and leave the other zones where they are', () => {
    const map = staged();
    expect(moveStage(map, 'b', -1).zones.map(({ id }) => id)).toEqual(['b', 'start', 'finish', 'a', 'c']);
    expect(moveStage(map, 'a', 2).zones.map(({ id }) => id)).toEqual(['b', 'start', 'finish', 'c', 'a']);
    expect(moveStage(map, 'a', -1)).toBe(map);
    expect(moveStage(map, 'start', 1)).toBe(map);
  });

  it('are found by their box and by their spawn', () => {
    const things = thingsOf(staged());
    const pick = (...keys: readonly string[]): string | null => stageOf(keys.flatMap((key) => things.get(key) ?? []));
    expect([pick('b'), pick(spawnKey('b')), pick('start'), pick(spawnKey()), pick('a', 'b'), pick()]).toEqual(['b', 'b', null, null, null, null]);
  });
});

describe('the spawn of a new stage', () => {
  it('stands on the floor in it and looks on to the finish', () => {
    expect(spawnFor(emptyMap('bhop'), { min: [-64, 0, -376], max: [64, 96, -248] })).toEqual({ at: [0, 0, -312], yaw: 0 });
  });

  it('moves aside where something is in the way', () => {
    const map = emptyMap('bhop');
    const box = { min: [-128, 0, -128], max: [128, 96, 128] } as const;
    const blocked: MapFile = { ...map, parts: [...map.parts, { id: 'pillar', type: 'block', min: [-32, 0, -32], max: [32, 200, 32] }] };
    const { at: [x, y, z] } = spawnFor(blocked, box);
    expect(y).toBe(0);
    expect(Math.max(Math.abs(x), Math.abs(z))).toBeGreaterThanOrEqual(48);
  });
});

describe('a box that is drawn', () => {
  it('fits the block it is drawn on', () => {
    expect(boxOverFloor({ from: [10, 0, 10], to: [120, 0, 121], grid: 16, on: FLOOR }, 96)).toEqual({ min: [0, 0, 0], max: [128, 96, 128] });
  });

  it('is the same from whichever corner, and never empty', () => {
    const one = boxOverFloor({ from: [500, 8, 300], to: [100, 8, 700], grid: 16, on: null }, 96);
    expect(one).toEqual(boxOverFloor({ from: [100, 8, 700], to: [500, 8, 300], grid: 16, on: null }, 96));
    expect(boxOverFloor({ from: [32, 0, 32], to: [33, 0, 33], grid: 16, on: null }, 96)).toEqual({ min: [32, 0, 32], max: [48, 96, 48] });
  });

  it('gets its height from the hand in a view from the front, or a usual one', () => {
    const drawing = { from: [0, 0, 0], to: [128, 160, 0], grid: 16, on: null } as const;
    expect(boxStanding(drawing, 0, [-64, 64], 96)).toEqual({ min: [0, 0, -64], max: [128, 160, 64] });
    expect(boxStanding({ ...drawing, to: [128, 2, 0] }, 0, [-64, 64], 96).max[1]).toBe(96);
  });

  it('becomes the last stage, with a spawn', () => {
    const { map, selection } = addZone(staged(), 'stage', { min: [-128, 0, -752], max: [128, 96, -496] });
    const last = stagesOf(map).at(-1);
    expect(last?.number).toBe(5);
    expect([...(selection ?? [])]).toEqual([last?.zone.id]);
  });
});

function isHidden(seen: MapFile, off = ''): boolean {
  return isCovered(seen, [0, 50, 200], [0, 50, -200], (key) => key === off);
}

it('hides names behind walls, but not behind glass', () => {
  const map = emptyMap('bhop');
  const wall = (surface?: 'glass'): MapFile => ({ ...map, parts: [{ id: 'wall', type: 'block', min: [-100, 0, -10], max: [100, 100, 10], ...(surface === undefined ? {} : { surface }) }] });
  expect([isHidden(wall()), isHidden(wall('glass')), isHidden(wall(), 'wall')]).toEqual([true, false, false]);
});

it('sends every fall to the spawn while there is no finish', () => {
  const map = staged();
  const sandbox = roomSandbox(roomOf('test', { ...map, zones: map.zones.filter(({ type }) => type !== 'finish') }));
  const place = (x: number, y: number, z: number): void => {
    Object.assign(sandbox.player.origin, { x, y, z });
    sandbox.tick(TEST_DT);
  };
  place(0, 1, -312);
  expect(sandbox.run.phase).toBe('idle');
  place(0, -5000, -312);
  sandbox.tick(TEST_DT);
  expect(sandbox.player.origin.z).toBeCloseTo(map.spawn.at[2], 0);
});
