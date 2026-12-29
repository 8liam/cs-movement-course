import { expect, it } from 'vitest';
import { layMap } from '../map-file/lay-map';
import { booster, moverMap } from '../testing/mover-rooms';
import { boosterData } from './mover-mesh';

const CORNERS_OF_A_FACE = 6;

function facesOf(plan: Parameters<typeof booster>[0]): { readonly count: number; readonly through: readonly number[] } {
  const { boosters, world } = layMap(moverMap([booster(plan)]));
  const { position, through } = boosterData(boosters, world);
  return { count: position.length / 3 / CORNERS_OF_A_FACE, through: through.filter((_, index) => index % CORNERS_OF_A_FACE === 0) };
}

it('leaves out the side of a booster that lies on the floor', () => {
  expect(facesOf({}).count).toBe(5);
  expect(facesOf({ min: [-64, 100, -200], max: [64, 108, -72] }).count).toBe(6);
});

it('has rings on the faces that it pushes through, and arrows on all others', () => {
  const high = { min: [-64, 100, -200], max: [64, 164, -72] } as const;
  const rings = (pitch: number): number => facesOf({ ...high, pitch }).through.filter((value) => value === 1).length;
  expect([rings(90), rings(0), rings(45)]).toEqual([2, 2, 0]);
});
