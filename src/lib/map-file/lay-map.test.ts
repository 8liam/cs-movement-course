import { describe, expect, it } from 'vitest';
import { FREE_MOVEMENT, KSF_MOVEMENT, KZT_MOVEMENT, KZ_MOVEMENT, SKZ_MOVEMENT, STOCK_MOVEMENT, SURF_PRESPEED } from '../room/room.config';
import { buildMap } from '../map/map';
import { FIXTURE_TEXTS, mapWith, mustRead } from '../testing/map-files';
import { tickRateOf } from '../room/tick-rate';
import { layMap, mapTickRate, roomOf } from './lay-map';
import { EDGE_ROOM, KILL_ROOM } from './map-file.config';
import type { MapFile } from './map-file.types';

const definitionOf = (more: Parameters<typeof mapWith>[0]): ReturnType<typeof roomOf> => roomOf('test', mapWith(more));

const rateOf = (more: Parameters<typeof mapWith>[0]): number => tickRateOf(definitionOf(more));

describe('what a file leaves out', () => {
  it.each([
    ['bhop', FREE_MOVEMENT, undefined, false],
    ['surf', FREE_MOVEMENT, SURF_PRESPEED, false],
    ['kz', KZ_MOVEMENT, undefined, true],
    ['kzt', KZT_MOVEMENT, undefined, true],
    ['skz', SKZ_MOVEMENT, undefined, true],
    ['vnl', STOCK_MOVEMENT, undefined, true],
    ['stock', STOCK_MOVEMENT, undefined, false],
    ['ksf', KSF_MOVEMENT, SURF_PRESPEED, false],
  ] as const)('comes from the preset %s', (movement, settings, prespeed, checkpoints) => {
    const room = definitionOf({ movement });
    expect(room.settings).toEqual(settings);
    expect(room.prespeed).toBe(prespeed);
    expect(room.checkpoints).toBe(checkpoints);
  });

  it('has the tick rate of the preset, or else the usual one', () => {
    expect(rateOf({ movement: 'surf' })).toBe(128);
    expect(rateOf({ movement: 'ksf' })).toBe(66);
    expect(rateOf({ movement: 'ksf', tickRate: 100 })).toBe(100);
    // A preset that is written out is only its movement.
    expect(rateOf({ movement: KSF_MOVEMENT })).toBe(128);
    for (const map of [{ movement: 'surf' }, { movement: 'ksf' }, { movement: 'ksf', tickRate: 100 }] as const) expect(mapTickRate(map)).toBe(rateOf(map));
  });

  it('can be written over', () => {
    expect(definitionOf({ movement: 'surf', prespeed: null }).prespeed).toBeUndefined();
    expect(definitionOf({ movement: 'surf', prespeed: 300 }).prespeed).toBe(300);
    expect(definitionOf({ movement: 'kz', checkpoints: false }).checkpoints).toBe(false);
    const own = { ...STOCK_MOVEMENT, airAccelerate: 1000 };
    expect(definitionOf({ movement: own }).settings).toEqual(own);
  });

  it('puts the fall under the lowest part, and the edge around everything but the signs', () => {
    const parts = [{ id: 'deep', type: 'water', min: [0, -500, 0], max: [10, -400, 10] }] as const;
    const signs = [{ id: 'far', text: 'far', at: [9000, 0, 0], on: 'floor' }] as const;
    const zones = [{ id: 'mid', type: 'stage', min: [0, 0, 0], max: [2000, 50, 10], spawn: { at: [0, 0, 3000], yaw: 0 } }] as const;
    const { bounds, killY, lowest } = definitionOf({ parts, signs, zones });
    expect(killY).toBe(-500 - KILL_ROOM);
    expect(lowest).toBe(killY);
    expect(bounds).toEqual({ min: [-256 - EDGE_ROOM, -500 - EDGE_ROOM, -256 - EDGE_ROOM], max: [2000 + EDGE_ROOM, 96 + EDGE_ROOM, 3000 + EDGE_ROOM] });
    expect(definitionOf({ killY: -70 }).killY).toBe(-70);
  });

  it('gives every stage a height to fall below', () => {
    const stage = { type: 'stage', min: [0, 0, 0], max: [10, 50, 10], spawn: { at: [0, 0, 0], yaw: 0 } } as const;
    const map = mapWith({ killY: -900, fallsBelow: -100, zones: [{ id: 'a', ...stage }, { id: 'b', ...stage, fallsBelow: -300, isWarp: true }] });
    const { definition, stages } = layMap(map);
    expect(definition.lowest).toBe(-100);
    expect(stages.map(({ lowest, isWarp }) => [lowest, isWarp])).toEqual([[-900, false], [-300, true]]);
  });

  it('can be the whole map: no parts at all', () => {
    const { definition, solids } = layMap({ ...mapWith(), parts: [], zones: [] });
    expect(solids).toEqual([]);
    expect(definition.killY).toBe(-KILL_ROOM);
    expect(definition.score).toBe('none');
  });
});

it('has a clock only with a start and a finish', () => {
  const map = mapWith();
  const without = (type: string): MapFile => ({ ...map, zones: map.zones.filter((zone) => zone.type !== type) });
  expect(roomOf('test', map).score).toBe('time');
  expect(roomOf('test', without('start')).score).toBe('none');
  expect(roomOf('test', without('finish')).score).toBe('none');
});

it('keeps parts, zones and signs in the order of the file', () => {
  const map = mapWith({
    parts: [{ id: 'b', type: 'block', min: [0, 0, 0], max: [1, 1, 1] }, { id: 'a', type: 'block', min: [2, 0, 0], max: [3, 1, 1] }],
    signs: [{ id: 'one', text: 'one', at: [0, 0, 0], on: 'floor' }, { id: 'two', text: 'two', at: [0, 50, 0], on: 'wall', yaw: 90 }],
  });
  const { solids, labels } = layMap(map);
  expect(solids.map(({ partId }) => partId)).toEqual(['floor', 'b', 'a']);
  expect(labels.map(({ text }) => text)).toEqual(['one', 'two']);
});

it('is the same alone and beside others', () => {
  const definitions = [...FIXTURE_TEXTS].slice(0, 2).map(([id, text]) => roomOf(id, mustRead(text)));
  const { rooms } = buildMap(definitions);
  for (const [index, definition] of definitions.entries()) expect(rooms[index]).toEqual(buildMap([definition]).rooms[0]);
});
