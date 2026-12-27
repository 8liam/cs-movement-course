import { cos, sin } from '@unsurf/cs-movement';
import { expect, it } from 'vitest';
import type { QuarterTurns } from './geometry.types';
import { turnOf, turnPoint, turnerOf } from './turn';

it('turns by quarters exactly, whatever the number of whole turns', () => {
  for (const [yaw, turns] of [[90, 1], [-270, 1], [180, 2], [540, 2], [270, 3], [-90, 3], [3600, 0]] as const satisfies readonly (readonly [number, QuarterTurns])[]) {
    expect(turnerOf(yaw)([3, 5, 7])).toEqual(turnPoint([3, 5, 7], turns));
  }
  expect(turnOf(90)).toEqual([0, 1]);
});

it('turns by anything else with the maths of the physics', () => {
  expect(turnOf(30)).toEqual([cos(Math.PI / 6), sin(Math.PI / 6)]);
});
