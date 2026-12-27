import { describe, expect, it } from 'vitest';
import { emptyMap } from '../map-file/empty-map';
import type { MapFile } from '../map-file/map-file.types';
import { keyOf } from '../editor/things';
import { inSight } from './sight';

const WALL = { type: 'block', id: 'wall', min: [-500, -100, 300], max: [500, 900, 332] } as const;

function mapWith(parts: MapFile['parts']): MapFile {
  return { ...emptyMap('bhop'), parts };
}

describe('inSight', () => {
  it('stays in front of a wall', () => {
    const at = inSight(mapWith([WALL]), [0, 64, 0], [0, 64, 500], () => false);
    expect(at).toEqual([0, 64, 276]);
  });

  it('goes all the way when nothing is there, or the wall is behind it', () => {
    expect(inSight(mapWith([]), [0, 64, 0], [0, 64, 500], () => false)).toEqual([0, 64, 500]);
    expect(inSight(mapWith([WALL]), [0, 64, 0], [0, 64, 200], () => false)).toEqual([0, 64, 200]);
  });

  it('looks through what does not count', () => {
    expect(inSight(mapWith([WALL]), [0, 64, 0], [0, 64, 500], (key) => key === keyOf({ kind: 'part', item: WALL }))).toEqual([0, 64, 500]);
  });

  it('does not go backwards with the wall right behind', () => {
    expect(inSight(mapWith([WALL]), [0, 64, 290], [0, 64, 500], () => false)).toEqual([0, 64, 290]);
  });
});
