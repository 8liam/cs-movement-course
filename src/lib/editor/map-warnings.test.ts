import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { emptyMap } from '../map-file/empty-map';
import type { MapFile } from '../map-file/map-file.types';
import { MapEditor } from './map-editor';
import { MapWarnings, findWarnings } from './map-warnings';
import { WARNING_TIMES } from './map-warnings.config';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const map = emptyMap('bhop');
const withoutFinish: MapFile = { ...map, zones: map.zones.filter(({ type }) => type !== 'finish') };

it('says what each is about and leaves the name out of the text', () => {
  expect(findWarnings(map)).toEqual([]);
  const spawnInAir: MapFile = {
    ...map,
    spawn: { at: [0, 300, 0], yaw: 0 },
    zones: [...map.zones, { id: 'far', type: 'stage', min: [-64, 0, -376], max: [64, 96, -248], spawn: { at: [900, 0, 0], yaw: 0 } }],
  };
  expect(findWarnings(spawnInAir).map(({ key, text }) => [key, text.slice(0, 20)])).toEqual([['@', 'The spawn is in the '], ['@far', 'The spawn is in the ']]);
  expect(findWarnings(withoutFinish)).toEqual([{ key: null, text: expect.stringMatching(/^There is no finish/), missing: 'finish' }]);
});

it('waits for a rest, and for the end of a drag', () => {
  const editor = new MapEditor(map);
  const warnings = new MapWarnings(editor);
  const heard = vi.fn();
  warnings.subscribe(heard);
  editor.change('Delete', () => ({ map: withoutFinish }));
  expect(warnings.list).toEqual([]);
  vi.advanceTimersByTime(WARNING_TIMES.most);
  expect(warnings.list).toHaveLength(1);

  const drag = editor.startDrag('Move');
  drag.update((start) => ({ ...start, title: 'Moved' }));
  vi.advanceTimersByTime(WARNING_TIMES.most);
  expect(heard).toHaveBeenCalledTimes(1);
  drag.end();
  vi.advanceTimersByTime(WARNING_TIMES.most);
  expect(heard).toHaveBeenCalledTimes(2);
});
