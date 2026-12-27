import { describe, expect, it } from 'vitest';
import type { Point } from '../geometry/geometry.types';
import type { MapPart, RampPart } from '../map-file/map-file.types';
import { MapEditor } from '../editor/map-editor';
import { EditorHand } from '../testing/editor-hand';
import { mapWith } from '../testing/map-files';
import { holeHandles } from './hole-handles';
import { measure } from './measure-tool';
import { rampHandles } from './ramp-handles';
import { snapPoint } from './snap-point';

const RAMP: RampPart = { id: 'ramp', type: 'ramp', at: [0, 512, 0], yaw: 0, face: 'right', length: 1200, fall: 0.3, width: 320, steepness: 1.25 };

function start(part: MapPart): { readonly editor: MapEditor; readonly hand: EditorHand; readonly part: () => MapPart | undefined } {
  const editor = new MapEditor(mapWith({ parts: [part] }));
  editor.select([part.id]);
  return { editor, hand: new EditorHand(editor), part: () => editor.map.parts.find(({ id }) => id === part.id) };
}

describe('the bend of a ramp', () => {
  const AROUND: readonly Point[] = [[-1300, 0, -1300], [1300, 0, 1300]];

  it('follows the hand to the right, warns there at once, and is one step to undo', () => {
    const { editor, hand, part } = start(RAMP);
    hand.look('top', AROUND);
    const { from, dragging } = hand.grab(rampHandles, 'ramp-turn');
    for (let x = 0; x <= 60; x += 10) dragging.move(hand.pointer({ x: from.x + x, y: from.y }));
    expect(part()).toMatchObject({ turn: expect.toSatisfy((turn: number) => turn < 0 && turn % 5 === 0) });
    expect(dragging.note?.()).toContain('Warning: bends toward the right side');
    dragging.end();
    editor.undo();
    expect(part()).toEqual(RAMP);
  });

  it('stops where the format does, says why, and puts it back when it is called off', () => {
    const wide = { ...RAMP, back: 320 };
    const { editor, hand, part } = start(wide);
    hand.look('top', AROUND);
    const { dragging, from } = hand.grab(rampHandles, 'ramp-turn');
    const pivot = hand.spot(RAMP.at);
    const reach = Math.hypot(from.x - pivot.x, from.y - pivot.y);
    for (let degrees = 0; degrees <= 175; degrees += 5) {
      const angle = (degrees * Math.PI) / 180;
      dragging.move(hand.pointer({ x: Math.round(pivot.x - Math.sin(angle) * reach), y: Math.round(pivot.y - Math.cos(angle) * reach) }));
    }
    const now = part();
    const turn = now?.type === 'ramp' ? (now.turn ?? 0) : 0;
    expect(turn).toBeGreaterThan(180);
    expect(turn).toBeLessThan(350);
    expect(dragging.note?.()).toContain('at most');
    dragging.cancel();
    expect(part()).toEqual(wide);
    expect(editor.undoLabel).toBeNull();
  });
});

it('gives no handles for two ramps at once', () => {
  const { editor, hand } = start(RAMP);
  editor.select(['ramp', 'floor']);
  hand.look('top', [[-100, 0, -1300], [100, 0, 100]]);
  expect(rampHandles(hand.context)).toEqual([]);
});

it('pulls the hole of a window from the side that is seen', () => {
  const { hand, part } = start({ id: 'wall', type: 'window', min: [0, 0, 0], max: [256, 192, 16], hole: { min: [64, 48], max: [192, 144] } });
  hand.look('front', [[0, 0, 0], [256, 192, 16]]);
  const [a, b] = [hand.spot([192, 144, 16]), hand.spot([224, 160, 16])];
  const { from, dragging } = hand.grab(holeHandles, 'hole-1,1');
  dragging.move(hand.pointer({ x: from.x + b.x - a.x, y: from.y + b.y - a.y }));
  dragging.end();
  expect(part()).toMatchObject({ hole: { min: [64, 48], max: [224, 160] } });
  hand.look('side', [[0, 0, 0], [256, 192, 16]]);
  expect(holeHandles(hand.context)).toEqual([]);
});

describe('measuring', () => {
  const { hand } = start({ id: 'far', type: 'block', min: [-64, 0, -700], max: [64, 32, -600] });

  it('tells across, up and in all, exactly', () => {
    expect(measure([0, 0, 0], [30, -20, 40])).toEqual({ across: 50, up: -20, total: expect.closeTo(Math.hypot(50, 20), 9) });
  });

  it('finds a corner, an edge and the place straight across a gap', () => {
    hand.look('top', [[-100, 0, -760], [100, 0, -240]]);
    const near = (point: Point, x: number, y: number, first: Point | null = null, isFree = false): ReturnType<typeof snapPoint> => {
      const spot = hand.spot(point);
      return snapPoint(hand.context, hand.pointer({ x: spot.x + x, y: spot.y + y }, { isFree }), first);
    };
    expect(near([64, 32, -600], 3, -4)).toMatchObject({ on: 'corner', at: [64, 32, -600] });
    const edge = near([30, 32, -600], 0, 3);
    expect(edge?.on).toBe('edge');
    expect(edge?.at[2]).toBe(-600);
    // From a point on the floor to the block across the gap: the shortest way.
    expect(near([20, 32, -600], 4, 2, [16, 0, -256])).toMatchObject({ on: 'square', at: [16, 32, -600] });
    expect(near([64, 32, -600], -3, -4, null, true)?.on).toBe('surface');
    expect(near([0, 0, -400], 0, 0)).toBeNull();
  });
});
