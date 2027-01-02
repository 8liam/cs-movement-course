import { describe, expect, it } from 'vitest';
import { layMap, roomOf } from '../../src/lib/map-file/lay-map';
import { readMap } from '../../src/lib/map-file/read-map';
import { writeMap } from '../../src/lib/map-file/write-map';
import { mustRead } from '../../src/lib/testing/map-files';
import { roomSandbox } from '../../src/lib/testing/room-sandbox';
import { TEST_DT } from '../../src/lib/testing/testing.config';
import { convertVmf } from './convert';
import { IMPORTS } from './vmf.config';
import type { ImportPlan } from './vmf.types';

const FILES = import.meta.glob<string>('../../fixtures/imported/*.json', { query: '?raw', import: 'default', eager: true });
const TEXTS = new Map(Object.entries(FILES).map(([path, text]) => [path.replace(/^.*\/|\.json$/g, ''), text]));

const PLAN: ImportPlan = {
  id: 'small', source: 'small', title: 'small', author: 'someone', home: 'home',
  start: { min: [0, 0, 16], max: [128, 128, 144] },
  finish: { min: [512, 0, 16], max: [640, 128, 144] },
};

type Triple = readonly [number, number, number];

/** A box as Hammer writes it. Three points of each side, clockwise seen from outside. */
function solid(id: number, [x, y, z]: Triple, [X, Y, Z]: Triple, material = 'DEV/FLOOR'): string {
  const planes = [
    [[x, Y, Z], [X, Y, Z], [X, y, Z]], [[x, y, z], [X, y, z], [X, Y, z]],
    [[x, Y, Z], [x, y, Z], [x, y, z]], [[X, Y, z], [X, y, z], [X, y, Z]],
    [[X, Y, Z], [x, Y, Z], [x, Y, z]], [[X, y, z], [x, y, z], [x, y, Z]],
  ];
  const sides = planes.map((points) => `side\n{\n"plane" "${points.map((point) => `(${point.join(' ')})`).join(' ')}"\n"material" "${material}"\n}`);
  return `solid\n{\n"id" "${id}"\n${sides.join('\n')}\n}`;
}

function entity(keys: Readonly<Record<string, string>>, inside = ''): string {
  return `entity\n{\n${Object.entries(keys).map(([key, value]) => `"${key}" "${value}"`).join('\n')}\n${inside}\n}`;
}

const FLOORS = `world\n{\n${solid(1, [0, 0, 0], [128, 128, 16])}\n${solid(2, [512, 0, 0], [640, 128, 16])}\n${solid(3, [-512, -512, 512], [1024, 512, 528], 'TOOLS/TOOLSSKYBOX')}\n}`;
const HOME = entity({ classname: 'info_teleport_destination', targetname: 'home', origin: '64 32 48', angles: '0 90 0' });
const FALL = entity({ classname: 'trigger_teleport', target: 'home' }, solid(4, [-512, -512, -128], [1024, 512, -64], 'TOOLS/TOOLSTRIGGER'));

describe('a VMF', () => {
  it('becomes a map with the same solids, turned so that Y is up', () => {
    const { text, notes } = convertVmf([FLOORS, HOME, FALL].join('\n'), PLAN);
    const map = mustRead(text);
    expect(notes).toEqual([]);
    expect(map.spawn).toEqual({ at: [-32, 16, -64], yaw: 90 });
    expect(map.parts).toEqual([
      { id: 'solid-1', type: 'block', min: [-128, 0, -128], max: [0, 16, 0], surface: 'start' },
      { id: 'solid-2', type: 'block', min: [-128, 0, -640], max: [0, 16, -512], surface: 'goal' },
      { id: 'solid-3', type: 'block', min: [-512, 512, -1024], max: [512, 528, 512], surface: 'glass' },
    ]);
    expect(map.zones.at(-1)).toEqual({ id: 'reset-4', type: 'reset', min: [-512, -128, -1024], max: [512, -64, 512] });
  });

  it.each([
    ['a push', entity({ classname: 'trigger_push', speed: '500' })],
    ['gravity', entity({ classname: 'trigger_multiple' }, 'connections\n{\n"OnEndTouch" "!activator,AddOutput,gravity -1,0,-1"\n}')],
    ['a filter', entity({ classname: 'trigger_teleport', target: 'home', filtername: 'bhop' })],
    ['a teleport to elsewhere', entity({ classname: 'trigger_teleport', target: 'stage2' })],
  ])('is refused when it would play in another way here: %s', (_, more) => {
    expect(() => convertVmf([FLOORS, HOME, more].join('\n'), PLAN)).toThrow();
  });
});

describe('the imported maps', () => {
  it('are those with a plan', () => {
    expect([...TEXTS.keys()].toSorted()).toEqual(IMPORTS.map(({ id }) => id).toSorted());
  });

  it.each([...TEXTS])('read without a warning, and begin on the ground in the start zone: %s', (id, text) => {
    const reading = readMap(text);
    expect(reading.ok && reading.warnings).toEqual([]);
    expect(writeMap(mustRead(text))).toBe(text);
    expect(layMap(mustRead(text), id).solids.length).toBe(mustRead(text).parts.length);
    const sandbox = roomSandbox(roomOf(id, mustRead(text)));
    for (let tick = 0; tick < 64; tick++) sandbox.tick(TEST_DT);
    expect(sandbox.player.onGround).toBe(true);
    expect(sandbox.run.phase).toBe('armed');
  });
});
