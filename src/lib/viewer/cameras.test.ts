import { describe, expect, it } from 'vitest';
import { layMap } from '../map-file/lay-map';
import { boxesOf, cornersOf, aimOf, lensOf } from '../overlook/overlook';
import { openRoom } from '../overlook/open-room';
import { dot, subtract } from '../geometry/vector';
import type { View } from '../render/stage.types';
import { FIXTURE_TEXTS, mapWith, mustRead } from '../testing/map-files';
import { FollowCamera, turnBetween } from './follow-camera';
import { Orbit } from './orbit';
import { fovFor } from './phone-fov';
import { EYE_FOV, FOLLOW, LEAST_WIDTH_FOV } from './viewer.config';

const RADIANS = Math.PI / 180;

function eyes(): View {
  return { x: 0, y: 64, z: 0, yaw: 0, pitch: 0, fov: 90, submerged: false, room: 'test' };
}

it('turns the shorter way around', () => {
  expect(turnBetween(350, 10)).toBeCloseTo(20);
  expect(turnBetween(10, 350)).toBeCloseTo(-20);
  expect(turnBetween(-900, 0)).toBeCloseTo(180 * Math.sign(turnBetween(-900, 0)));
  expect(turnBetween(0, 725)).toBeCloseTo(5);
});

describe('FollowCamera', () => {
  const spot = { x: 0, y: 0, z: 0, height: 72 };

  it('stands behind the player and looks at them', () => {
    const view = eyes();
    new FollowCamera().place(view, spot, layMap(mapWith(), 'test').world, 0);
    expect(view.z).toBeGreaterThan(FOLLOW.distance / 2);
    expect(view.yaw).toBe(0);
  });

  it('comes closer rather than into a wall', () => {
    const wall = mapWith({ parts: [{ id: 'wall', type: 'block', min: [-256, 0, 60], max: [256, 512, 76] }] });
    const view = eyes();
    new FollowCamera().place(view, spot, layMap(wall, 'test').world, 0);
    expect(view.z).toBeGreaterThan(0);
    expect(view.z).toBeLessThan(60);
  });

  it('turns after the player over time, and at once after a jump in the run', () => {
    const { world } = layMap(mapWith(), 'test');
    const camera = new FollowCamera();
    camera.place(eyes(), spot, world, 0);
    const soft = { ...eyes(), yaw: 90 };
    camera.place(soft, spot, world, 1 / 60);
    expect(soft.yaw).toBeGreaterThan(0);
    expect(soft.yaw).toBeLessThan(45);
    camera.reset();
    const hard = { ...eyes(), yaw: 90 };
    camera.place(hard, spot, world, 1 / 60);
    expect(hard.yaw).toBeCloseTo(90);
  });
});

describe('Orbit', () => {
  it.each([...FIXTURE_TEXTS.keys()])('has all of the map in the picture from every side, upright and on its side: %s', (id) => {
    const room = openRoom(layMap(mustRead(FIXTURE_TEXTS.get(id) ?? ''), id));
    const corners = boxesOf(room).flatMap(cornersOf);
    const orbit = new Orbit(room);
    for (const aspect of [390 / 844, 844 / 390]) {
      for (let side = 0; side < 6; side++) {
        orbit.turn(60);
        const view = orbit.view(aspect);
        const { ahead, right, up } = aimOf(view.yaw, view.pitch);
        const lens = lensOf(view.fov, aspect);
        const isIn = corners.every((corner) => {
          const way = subtract(corner, [view.x, view.y, view.z]);
          const depth = dot(way, ahead);
          return depth > 0 && Math.abs(dot(way, right)) <= lens.across * depth && Math.abs(dot(way, up)) <= lens.high * depth;
        });
        expect(isIn).toBe(true);
      }
    }
  });
});

describe('fovFor', () => {
  it('is that of the game on its side, and wider upright', () => {
    expect(fovFor(844 / 390)).toBeCloseTo(EYE_FOV);
    const across = lensOf(fovFor(390 / 844), 390 / 844).across;
    expect(across).toBeGreaterThan(lensOf(EYE_FOV, 390 / 844).across);
    expect(across).toBeLessThanOrEqual(Math.tan((LEAST_WIDTH_FOV * RADIANS) / 2) + 1e-9);
  });
});
