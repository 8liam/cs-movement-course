import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { Point } from '../geometry/geometry.types';
import { FREE_MOVEMENT } from '../room/room.config';
import { mapWith } from '../testing/map-files';
import { layMap } from './lay-map';
import { LIBRARY_VERSION, PHYSICS_VERSION, RULES_VERSION } from '../sandbox/sandbox.config';
import type { MapFile, MapPart, MapZone } from './map-file.types';
import { hashInput, mapHash } from './map-hash';

const PHYSICS_PACKAGE = 'node_modules/@unsurf/cs-movement/package.json';
const STAGE = { id: 'stage', type: 'stage', min: [0, 0, 0], max: [50, 50, 50], spawn: { at: [0, 0, 0], yaw: 0 }, fallsBelow: -100 } as const satisfies MapZone;
const PARTS = [
  { id: 'one', type: 'block', min: [0, 0, -500], max: [100, 100, -400] },
  { id: 'two', type: 'ladder', min: [0, 0, -700], max: [100, 100, -690] },
  { id: 'three', type: 'water', min: [0, 0, -900], max: [100, 100, -800] },
  { id: 'four', type: 'wedge', min: [300, 0, -500], max: [400, 100, -400], rise: 'east' },
] as const satisfies readonly MapPart[];
const SIGN = { id: 'sign', text: 'Hello', at: [0, 0, 0], on: 'floor' } as const;
const BASE = mapWith({ parts: PARTS, zones: [STAGE, { id: 'pit', type: 'reset', min: [0, 0, -900], max: [9, 9, -800] }], signs: [SIGN], killY: -600 });
const HASH = mapHash(layMap(BASE));

const editPart = (id: string, change: object): MapFile => ({ ...BASE, parts: BASE.parts.map((part) => (part.id === id ? { ...part, ...change } : part)) });
const editZone = (id: string, change: object): MapFile => ({ ...BASE, zones: BASE.zones.map((zone) => (zone.id === id ? { ...zone, ...change } : zone)) });

const hull = (corners: readonly Point[], yaw: number): MapFile => ({ ...BASE, parts: [{ id: 'hull', type: 'hull', points: corners, yaw }] });

describe('the hash', () => {
  it('is SHA-256 of the text, in hex', () => {
    expect(HASH).toBe(createHash('sha256').update(hashInput(layMap(BASE))).digest('hex'));
  });

  it('is the same whenever and under whatever id the map is laid out', () => {
    expect(mapHash(layMap(structuredClone(BASE), 'other'))).toBe(HASH);
  });

  it.each<[string, MapFile]>([
    ['the title', { ...BASE, title: 'Other' }],
    ['the author', { ...BASE, author: 'someone' }],
    ['the mode, which changes no physics', { ...BASE, mode: 'kz' }],
    ['the id and name of a part', editPart('one', { id: 'uno', name: 'Uno' })],
    ['paint', editPart('one', { surface: 'glass' })],
    ['the id and name of a zone', editZone('stage', { id: 'middle', name: 'Middle' })],
    ['the text and place of a sign', { ...BASE, signs: [{ ...SIGN, text: 'Bye', at: [999, 9000, 0] }] }],
    ['the usual tick rate, which older maps do not name', { ...BASE, tickRate: 128 }],
    ['movement that is written out, as older maps do', { ...BASE, movement: FREE_MOVEMENT }],
    ['the usual player, which older maps do not name', { ...BASE, movement: { ...FREE_MOVEMENT, game: 'csgo' } }],
    ['a default that is written out', { ...BASE, prespeed: null, checkpoints: false, fallsBelow: -600 }],
  ])('stays the same with another: %s', (_what, map) => {
    expect(mapHash(layMap(map))).toBe(HASH);
  });

  it.each<[string, MapFile]>([
    ['a block one unit wider', editPart('one', { max: [101, 100, -400] })],
    ['a ladder one unit higher', editPart('two', { max: [100, 101, -690] })],
    ['water one unit higher', editPart('three', { max: [100, 101, -800] })],
    ['a wedge the other way', editPart('four', { rise: 'west' })],
    ['a block turned', editPart('one', { yaw: 1 })],
    ['one part less', { ...BASE, parts: BASE.parts.slice(0, -1) }],
    ['the solids in another order', { ...BASE, parts: BASE.parts.toReversed() }],
    ['other movement', { ...BASE, movement: 'stock' }],
    ['the player of another game', { ...BASE, movement: { ...FREE_MOVEMENT, game: 'css' } }],
    ['another tick rate', { ...BASE, tickRate: 64 }],
    ['66 ticks', { ...BASE, tickRate: 66 }],
    ['100 ticks', { ...BASE, tickRate: 100 }],
    ['a prespeed', { ...BASE, prespeed: 260 }],
    ['checkpoints', { ...BASE, checkpoints: true }],
    ['the height of a fall', { ...BASE, killY: -601 }],
    ['the height of a fall in the first stage', { ...BASE, fallsBelow: -500 }],
    ['the spawn', { ...BASE, spawn: { at: [1, 0, 0], yaw: 0 } }],
    ['where the spawn looks', { ...BASE, spawn: { at: [0, 0, 0], yaw: 1 } }],
    ['how high the spawn looks', { ...BASE, spawn: { at: [0, 0, 0], yaw: 0, pitch: 1 } }],
    ['the start', editZone('start', { max: [256, 97, 256] })],
    ['the finish', editZone('finish', { max: [256, 97, -128] })],
    ['a reset', editZone('pit', { max: [9, 10, -800] })],
    ['a stage', editZone('stage', { max: [50, 51, 50] })],
    ['the spawn of a stage', editZone('stage', { spawn: { at: [1, 0, 0], yaw: 0 } })],
    ['the fall of a stage', editZone('stage', { fallsBelow: -101 })],
    ['a warp', editZone('stage', { isWarp: true })],
    ['no finish, so no clock', { ...BASE, zones: BASE.zones.filter(({ type }) => type !== 'finish') }],
  ])('changes with %s', (_what, map) => {
    expect(mapHash(layMap(map))).not.toBe(HASH);
  });

  it('stays the same with the zones of a kind in another order', () => {
    const more = (['start', 'finish', 'reset'] as const).map((type, index): MapZone => ({ id: `more-${index}`, type, min: [-9, 0, index], max: [9, 9, index + 1] }));
    const map: MapFile = { ...BASE, zones: [...BASE.zones, ...more] };
    expect(mapHash(layMap({ ...map, zones: map.zones.toReversed() }))).toBe(mapHash(layMap(map)));
    expect(mapHash(layMap(map))).not.toBe(HASH);
  });

  it('changes with the order of the stages', () => {
    const zones = [...BASE.zones, { ...STAGE, id: 'next', max: [60, 50, 50] }] as const satisfies readonly MapZone[];
    expect(mapHash(layMap({ ...BASE, zones: zones.toReversed() }))).not.toBe(mapHash(layMap({ ...BASE, zones })));
  });

  it('stays the same with the corners of a hull in another order', () => {
    const points: readonly Point[] = [[0, 0, 0], [160, 5, 0], [10, 0, 140], [150, 2, 150], [40, 90, 40], [110, 99, 90], [60, 90.5, 100]];
    for (const yaw of [0, 90, 33]) {
      const wanted = hashInput(layMap(hull(points, yaw)));
      for (let first = 1; first < points.length; first++) {
        const turned = [...points.slice(first), ...points.slice(0, first)];
        expect(hashInput(layMap(hull(turned, yaw)))).toBe(wanted);
        expect(hashInput(layMap(hull(turned.toReversed(), yaw)))).toBe(wanted);
      }
    }
  });

  it('counts `fallsBelow` only in a map with stages', () => {
    const plain: MapFile = { ...BASE, zones: BASE.zones.filter(({ type }) => type !== 'stage') };
    expect(mapHash(layMap({ ...plain, fallsBelow: -500 }))).toBe(mapHash(layMap(plain)));
  });

  it('says nothing that old maps did not say', () => {
    expect(hashInput(layMap(BASE)).split('\n').slice(0, 5)).toEqual(['hash 1', 'physics 0.9.0', 'rules 2', 'movement 100 true false free false', 'score time']);
  });

  it('changes with half a degree', () => {
    expect(mapHash(layMap(editPart('one', { yaw: 0.5 })))).not.toBe(HASH);
  });

  it('changes with the physics, the rules and with the edge of the map', () => {
    const room = layMap(BASE);
    expect(hashInput(room, { physics: '0.0.1', rules: RULES_VERSION })).not.toBe(hashInput(room));
    expect(hashInput(room, { physics: PHYSICS_VERSION, rules: RULES_VERSION + 1 })).not.toBe(hashInput(room));
    const { min, max } = room.bounds;
    expect(hashInput({ ...room, bounds: { min, max: [max[0] + 1, max[1], max[2]] } })).not.toBe(hashInput(room));
    expect(hashInput({ ...room, bounds: { min, max: [max[0], max[1] + 1, max[2]] } })).toBe(hashInput(room));
  });

  it('knows the physics that is installed', () => {
    const { version } = z.object({ version: z.string() }).parse(JSON.parse(readFileSync(PHYSICS_PACKAGE, 'utf8')));
    expect(LIBRARY_VERSION).toBe(version);
  });
});
