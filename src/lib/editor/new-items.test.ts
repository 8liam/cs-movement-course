import { expect, it } from 'vitest';
import { emptyMap } from '../map-file/empty-map';
import type { MapFile } from '../map-file/map-file.types';
import { warningsOf } from '../map-file/warnings';
import type { Items } from './commands';
import { newItem, newItemAhead } from './new-items';
import type { Landing } from './new-items';
import { laidRoom } from './laid-room';

const ON_THE_SPAWN: Landing = { at: [0, 0, 40], normal: [0, 1, 0], yaw: 0, top: { min: [-128, -16, -128], max: [128, 0, 128] } };

const troubles = (map: MapFile): string[] => warningsOf(map, laidRoom(map)).map(({ message }) => message);
const withItems = (map: MapFile, { parts, zones, signs }: Items): MapFile => ({ ...map, parts: [...map.parts, ...parts], zones: [...map.zones, ...zones], signs: [...map.signs, ...signs] });

it.each(['bhop', 'surf', 'kz'] as const)('leaves the spawn free when a part is clicked in the palette: %s', (mode) => {
  const map = emptyMap(mode);
  const before = troubles(map);
  expect(troubles(withItems(map, newItem(map, 'block', ON_THE_SPAWN, 16)))).not.toEqual(before);
  for (const yaw of [0, 90, 180, -90]) {
    const items = newItemAhead(map, 'block', { ...ON_THE_SPAWN, yaw }, 16);
    expect(troubles(withItems(map, items))).toEqual(before);
  }
});

it('leaves a part where it is when it is in nobody\'s way', () => {
  const map = emptyMap('bhop');
  const landing: Landing = { ...ON_THE_SPAWN, at: [0, 0, -2000] };
  expect(newItemAhead(map, 'block', landing, 16)).toEqual(newItem(map, 'block', landing, 16));
});
