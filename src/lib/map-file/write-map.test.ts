import { expect, it } from 'vitest';
import { mapWith, mustRead } from '../testing/map-files';
import { emptyMap } from './empty-map';
import { KEY_ORDER } from './map-file.config';
import { KNOWN_KEYS } from './map-file.schema';
import type { MapFile } from './map-file.types';
import { writeMap } from './write-map';

const FULL: MapFile = mapWith({
  author: 'someone',
  movement: { stamina: false, prestrafe: 'kzt', bhopSpeedClamp: true, autobhop: false, airAccelerate: 12.5 },
  prespeed: null,
  checkpoints: true,
  killY: -900,
  fallsBelow: -800,
  spawn: { at: [0, 0, 0], yaw: 0.1, pitch: -5 },
  parts: [
    { id: 'wedge', name: 'A "wedge"', type: 'wedge', min: [0, 0, -500], max: [10, 10, -400], rise: 'west', low: 2, yaw: 12, surface: 'glass' },
    { id: 'hull', type: 'hull', points: [[0, 0, -700], [50, 0, -700], [0, 50, -700], [0, 0, -650]] },
    { id: 'column', type: 'column', at: [0, 0, -900], radius: 32, height: 1 / 3, sides: 5 },
    { id: 'ramp', type: 'ramp', at: [0, 0, -1000], yaw: 5, face: 'left', length: 500, fall: 0.1, fallAtEnd: 0.2, turn: -20, width: 100, steepness: 1.25, back: 0 },
    { id: 'window', type: 'window', min: [0, 0, -1800], max: [100, 100, -1790], hole: { min: [10, 10], max: [50, 50] } },
    { id: 'stairs', type: 'stairs', min: [0, 0, -2000], max: [100, 100, -1900], rise: 'east', steps: 4 },
    { id: 'ladder', type: 'ladder', min: [0, 0, -2100], max: [10, 100, -2096] },
    { id: 'water', type: 'water', min: [0, 0, -2300], max: [100, 100, -2200] },
    { id: 'platform', type: 'platform', min: [0, 0, -2500], max: [100, 16, -2400], yaw: 30, travel: [0, 64, -12.5], seconds: 1.5, wait: 1, offset: 0.25, surface: 'goal' },
    { id: 'booster', type: 'booster', min: [0, 0, -2700], max: [100, 16, -2600], yaw: 90, pitch: 45, speed: 800 },
  ],
  zones: [
    { id: 'middle', type: 'stage', min: [0, 0, -500], max: [10, 50, -400], spawn: { at: [0, 0, 0], yaw: 0 }, fallsBelow: -100, isWarp: true },
    { id: 'trap', type: 'reset', min: [0, 0, -600], max: [10, 50, -550] },
  ],
  signs: [{ id: 'sign', text: 'A\nB', at: [0, 0, 0], on: 'floor', yaw: 1, size: 40, align: 'left', tone: 'paper' }],
});

it.each([FULL, emptyMap('bhop'), emptyMap('surf'), emptyMap('kz')])('reads back what it wrote', (map) => {
  const text = writeMap(map);
  expect(mustRead(text)).toEqual(map);
  expect(writeMap(mustRead(text))).toBe(text);
});

it('writes the same text whatever the order of the keys', () => {
  const upsideDown = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(upsideDown);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).toReversed().map(([key, entry]) => [key, upsideDown(entry)]));
  };
  const text = writeMap(FULL);
  expect(writeMap(mustRead(JSON.stringify(upsideDown(FULL))))).toBe(text);
});

it('puts one part on a line, so a change to one is a change to one line', () => {
  const lines = writeMap(FULL).split('\n');
  const moved = writeMap({ ...FULL, parts: FULL.parts.map((part) => (part.id === 'hull' ? { ...part, surface: 'wall' } : part)) }).split('\n');
  expect(moved.length).toBe(lines.length);
  expect(moved.filter((line, index) => line !== lines[index]).length).toBe(1);
});

it('knows a place for every key of the format', () => {
  const lists = [KNOWN_KEYS.map, KNOWN_KEYS.signs, KNOWN_KEYS.spawn, KNOWN_KEYS.movement, KNOWN_KEYS.hole];
  const keys = [...lists, ...Object.values(KNOWN_KEYS.parts), ...Object.values(KNOWN_KEYS.zones)].flat();
  expect(keys.filter((key) => !KEY_ORDER.some((known) => known === key))).toEqual([]);
});

it('writes a new map like this', () => {
  expect(writeMap(emptyMap('kz'))).toMatchInlineSnapshot(`
    "{
      "version": 1,
      "title": "New map",
      "mode": "kz",
      "movement": "kz",
      "spawn": { "at": [0, 0, 64], "yaw": 0 },
      "parts": [
        { "id": "start-pad", "type": "block", "name": "Start", "min": [-128, -16, -128], "max": [128, 0, 128], "surface": "start" },
        { "id": "step-1", "type": "block", "name": "First jump", "min": [-64, 24, -328], "max": [64, 48, -200] },
        { "id": "finish-pad", "type": "block", "name": "Finish", "min": [-128, 72, -680], "max": [128, 96, -424], "surface": "goal" }
      ],
      "zones": [
        { "id": "start", "type": "start", "min": [-128, 0, -128], "max": [128, 96, 128] },
        { "id": "finish", "type": "finish", "min": [-128, 96, -680], "max": [128, 192, -424] }
      ],
      "signs": []
    }
    "
  `);
});
