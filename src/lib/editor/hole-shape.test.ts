import { describe, expect, it } from 'vitest';
import { WHOLE_HOLE, onWall, pullHole } from './hole-shape';
import type { WindowPart } from './hole-shape';

const WALL: WindowPart = { id: 'wall', type: 'window', min: [8, 4, 0], max: [264, 196, 16], hole: { min: [64, 48], max: [192, 144] } };

describe('a hole that is pulled', () => {
  it('puts the edge that is held on the grid of the map, not of the wall', () => {
    expect(pullHole(WALL, [1, 1], [20, 10], 16, 16).hole).toEqual({ min: [64, 48], max: [216, 156] });
    expect(pullHole(WALL, [-1, 0], [-20, 99], 16, 16).hole).toEqual({ min: [40, 48], max: [192, 144] });
  });

  it('stops at the end of the wall, and before the edge across from it', () => {
    expect(pullHole(WALL, [-1, -1], [-999, -999], 16, 16).hole.min).toEqual([0, 0]);
    expect(pullHole(WALL, [1, 1], [999, 999], 16, 16).hole.max).toEqual([256, 192]);
    expect(pullHole(WALL, [1, 1], [-999, -999], 16, 16).hole.max).toEqual([80, 64]);
  });

  it('keeps its size when all of it is moved', () => {
    expect(pullHole(WALL, WHOLE_HOLE, [999, -999], 16, 16).hole).toEqual({ min: [128, 0], max: [256, 96] });
  });
});

it('finds a place on a wall along either axis, and on one that is turned', () => {
  expect(onWall(WALL, [64, 48], 1)).toEqual([72, 52, 16]);
  expect(onWall({ ...WALL, min: [0, 4, 8], max: [16, 196, 264] }, [64, 48], 0)).toEqual([0, 52, 72]);
  const [x, y, z] = onWall({ ...WALL, yaw: 180 }, [64, 48], 1);
  expect([x, y, z]).toEqual([200, 52, 0]);
});
