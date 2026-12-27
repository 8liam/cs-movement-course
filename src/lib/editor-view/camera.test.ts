import { describe, expect, it } from 'vitest';
import type { Point } from '../geometry/geometry.types';
import { add, scale } from '../geometry/vector';
import { CAMERA_MODES, EditorCamera } from './camera';

function asWanted(_from: Point, wanted: Point): Point {
  return wanted;
}

function cameraIn(mode: (typeof CAMERA_MODES)[number]): EditorCamera {
  const camera = new EditorCamera();
  camera.resize(800, 600);
  camera.startAt([0, 0, 0], 0, asWanted);
  camera.look(37, -20);
  camera.setMode(mode, [100, 20, -300]);
  return camera;
}

describe.each(CAMERA_MODES)('the %s camera', (mode) => {
  it('sees a point where the line of sight through that pixel goes', () => {
    const camera = cameraIn(mode);
    for (const spot of [{ x: 400, y: 300 }, { x: 0, y: 0 }, { x: 733, y: 50 }]) {
      const { from, along } = camera.rayAt(spot);
      const seen = camera.project(add(from, scale(along, 500)));
      expect(seen?.x).toBeCloseTo(spot.x, 6);
      expect(seen?.y).toBeCloseTo(spot.y, 6);
    }
  });

  it('puts something in the middle and all of it in the picture', () => {
    const camera = cameraIn(mode);
    camera.focus({ min: [900, 0, -5000], max: [1500, 40, -4000] }, asWanted);
    const middle = camera.project([1200, 20, -4500]);
    expect(middle?.x).toBeCloseTo(400, 3);
    expect(middle?.y).toBeCloseTo(300, 3);
    for (const x of [900, 1500]) {
      for (const z of [-5000, -4000]) {
        const corner = camera.project([x, 0, z]);
        expect(corner?.x).toBeGreaterThan(0);
        expect(corner?.x).toBeLessThan(800);
        expect(corner?.y).toBeGreaterThan(0);
        expect(corner?.y).toBeLessThan(600);
      }
    }
  });

  it('moves only for what is not in view, and never turns', () => {
    const camera = cameraIn(mode);
    const box = { min: [900, 0, 4000], max: [1500, 40, 5000] } as const;
    const { yaw, pitch } = camera;
    expect(camera.shows(box)).toBe(false);
    camera.reveal(box, asWanted);
    expect(camera.shows(box)).toBe(true);
    expect([camera.yaw, camera.pitch]).toEqual([yaw, pitch]);
    const { state } = camera;
    camera.reveal(box, asWanted);
    expect(camera.state).toEqual(state);
  });

  it('moves when something hides what is in the picture', () => {
    const camera = cameraIn(mode);
    const box = { min: [900, 0, -5000], max: [1500, 40, -4000] } as const;
    camera.reveal(box, asWanted);
    const { state } = camera;
    camera.reveal(box, (middle, wanted) => add(scale(middle, 0.05), scale(wanted, 0.95)));
    if (mode === 'free') expect(camera.state).not.toEqual(state);
    else expect(camera.state).toEqual(state);
  });

  it('goes behind a wall that is too close to see all of something', () => {
    const camera = cameraIn(mode);
    const box = { min: [900, 0, -5000], max: [1500, 40, -4000] } as const;
    camera.reveal(box, (middle) => middle);
    expect(camera.shows(box)).toBe(true);
  });

  it('comes back to where it was', () => {
    const camera = cameraIn(mode);
    const { state } = camera;
    const other = new EditorCamera();
    other.restore(state);
    expect(other.state).toEqual(state);
  });
});

it('keeps what is under the pointer there when a flat view zooms', () => {
  const camera = cameraIn('top');
  const spot = { x: 650, y: 120 };
  const before = camera.rayAt(spot).from;
  camera.zoom(3, spot, null);
  const after = camera.rayAt(spot).from;
  for (const axis of [0, 1, 2] as const) expect(after[axis]).toBeCloseTo(before[axis], 6);
});

/** Pixels from the middle of the picture. */
function seenAt(mode: 'top' | 'front' | 'side', point: Point): readonly [number, number] {
  const camera = cameraIn(mode);
  camera.restore({ ...camera.state, flatAt: [0, 0, 0], flatHeight: 600 });
  const seen = camera.project(point);
  return [Math.round((seen?.x ?? 0) - 400), Math.round((seen?.y ?? 0) - 300)];
}

it('sees north up from above, and up on the walls', () => {
  expect(seenAt('top', [10, 99, -20])).toEqual([10, -20]);
  expect(seenAt('front', [10, 20, 99])).toEqual([10, -20]);
  expect(seenAt('side', [99, 20, -10])).toEqual([10, -20]);
});
