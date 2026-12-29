import { expect, it } from 'vitest';
import { EVERY_PART, EVERY_ZONE } from '../testing/every-part';
import { KNOWN_KEYS } from '../map-file/map-file.schema';
import type { Thing } from './editor.types';
import { fieldsOf, readField, readNumber, sharedValue, writeField } from './fields';

const PARTS = EVERY_PART.map((item): Thing => ({ kind: 'part', item }));
const ZONES = EVERY_ZONE.map((item): Thing => ({ kind: 'zone', item }));
const SIGN: Thing = { kind: 'sign', item: { id: 's', text: 'a', at: [0, 0, 0], on: 'wall' } };

/** The keys of the file that have a field. */
function keysWithField(thing: Thing): string[] {
  return [...new Set(fieldsOf([thing]).map(({ path }) => path.split('.')[0] ?? ''))];
}

it('has a field for every key of the format', () => {
  for (const thing of [...PARTS, ...ZONES]) {
    if (thing.kind !== 'part' && thing.kind !== 'zone') continue;
    const known = (thing.kind === 'part' ? KNOWN_KEYS.parts : KNOWN_KEYS.zones)[thing.item.type] ?? [];
    const own = new Set([...keysWithField(thing), 'type']);
    expect(known.filter((key) => !own.has(key)), thing.item.type).toEqual([]);
  }
  const own = new Set(keysWithField(SIGN));
  expect(KNOWN_KEYS.signs.filter((key) => !own.has(key))).toEqual([]);
});

it('keeps what was typed to the last digit', () => {
  const [block] = PARTS;
  if (block === undefined) throw new Error('No block.');
  const wide = writeField(block, 'size.0', 100.125);
  expect(wide).toMatchObject({ ok: true, value: { item: { min: [16, 0, -64], max: [116.125, 32, 16] } } });
  const odd = writeField(block, 'min.0', 0.1);
  expect(odd.ok && readField(odd.value, 'min.0')).toBe(0.1);
  expect(odd.ok && readField(odd.value, 'size.0')).toBe(79.9);
});

it('says what is wrong, and leaves out what is empty', () => {
  const [block, turned] = PARTS;
  if (block === undefined || turned === undefined) throw new Error('No block.');
  expect(writeField(block, 'max.1', -5)).toMatchObject({
    ok: false, problems: [{ message: 'Block "block-1": max y has to be more than min y. They are -5 and 0.' }],
  });
  const plain = writeField(turned, 'yaw', undefined);
  expect(plain.ok && 'yaw' in plain.value.item).toBe(false);
  const [, stage] = ZONES;
  if (stage === undefined) throw new Error('No stage.');
  expect(writeField(stage, 'spawn.at.1', 5)).toMatchObject({ ok: true, value: { item: { spawn: { at: [64, 5, 232], yaw: 90 } } } });
  expect(writeField(stage, 'spawn.yaw', undefined).ok).toBe(false);
});

it('shows for several things what all of them have', () => {
  const paths = fieldsOf(PARTS.filter(({ item }) => 'min' in item && !('speed' in item))).map(({ path }) => path);
  expect(paths).toEqual(['place', 'size', 'min', 'max', 'yaw']);
  expect(sharedValue(PARTS.slice(0, 2), 'min.0')).toBe(16);
  expect(sharedValue(PARTS.slice(0, 3), 'min.0')).toBeNull();
});

it('reads numbers and sums, and nothing else', () => {
  const cases = { '128': 128, ' -0.5 ': -0.5, '1,5': 1.5, '256+16': 272, '2*(3+4)-1': 13, '-(2)': -2, '10/4': 2.5, '.5+.25': 0.75, '0.1+0.2': 0.3 };
  for (const [text, value] of Object.entries(cases)) expect(readNumber(text), text).toBe(value);
  for (const text of ['', 'abc', '1 2', '1/0', '(1', '1)', '--', 'alert(1)', '1e999']) expect(readNumber(text), text).toBeNull();
});

it('moves both corners with the place, and keeps the size', () => {
  const [block] = PARTS;
  if (block === undefined) throw new Error('No block.');
  expect(readField(block, 'place.0')).toBe(16);
  expect(writeField(block, 'place.0', 0.1)).toMatchObject({ ok: true, value: { item: { min: [0.1, 0, -64], max: [64.1, 32, 16] } } });
  expect(writeField(block, 'place.0', undefined).ok).toBe(false);
});
