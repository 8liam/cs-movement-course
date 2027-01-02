import { expect, it } from 'vitest';
import { roomOf } from '../map-file/lay-map';
import { buildRoom } from '../map/map';
import { FREE_MOVEMENT } from '../room/room.config';
import { SPAWN_LIFT } from '../sandbox/sandbox.config';
import { mapWith } from '../testing/map-files';
import { feetBelow } from './play-spot';
import { EYE_HEIGHT } from './playtest.config';

const map = mapWith();
const room = { ...buildRoom(roomOf('test', map)), definition: { killY: -500, settings: FREE_MOVEMENT } };

it('puts the feet on the floor below the camera', () => {
  const feet = feetBelow(room, [10, 400, 20]);
  expect(feet?.[0]).toBe(10);
  // A spawn is lifted by this.
  expect((feet?.[1] ?? NaN) + SPAWN_LIFT).toBeCloseTo(0, 1);
  expect(feet?.[2]).toBe(20);
});

it('leaves them in the air when there is no floor', () => {
  expect(feetBelow(room, [5000, 400, 0])).toEqual([5000, 400 - EYE_HEIGHT, 0]);
});

it('says when nobody fits there, or has fallen already', () => {
  expect(feetBelow(room, [0, EYE_HEIGHT - 10, 0])).toBeNull();
  expect(feetBelow(room, [5000, -600, 0])).toBeNull();
});
