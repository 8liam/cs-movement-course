import type { Box, Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { add, dot, scale, subtract } from '../geometry/vector';
import { middleOf } from '../editor/bounds';
import type { Axis, BoxFace, Thing } from '../editor/editor.types';
import { furthest, slide } from '../editor/exact';
import { boxOf, sizeThing } from '../editor/size-thing';
import { withThings } from '../editor/things';
import { reachAlong } from './aim';
import { gapBetween, unitAlong } from './handle-shapes';
import { sizeText } from './numbers';
import type { Dragging, Handle, HandleSource, Pointer, ToolContext } from './tool.types';
import { COLOURS, HANDLE, HANDLE_RANK, STEP_NAMES, TOOL_TEXT } from './view.config';

const FACES: readonly BoxFace[] = ([0, 1, 2] as const satisfies readonly Axis[]).flatMap((axis) => [{ axis, side: 'min' }, { axis, side: 'max' }] as const);
/** Without a grid a side still stops somewhere when it can go no further. */
const FREE_STEP = 0.125;

function startSize({ editor, gridFor }: ToolContext, thing: Thing, { box, yaw }: { readonly box: Box; readonly yaw: number }, face: BoxFace, at: Point, way: Point, pointer: Pointer): Dragging {
  const start = reachAlong(pointer.ray, at, way) ?? 0;
  const { axis, side } = face;
  // The sides of a turned box do not lie on the grid. There its size does.
  const from = yaw === 0 ? box[side][axis] : box.max[axis] - box.min[axis];
  const outward = side === 'max' ? 1 : -1;
  const drag = editor.startDrag(STEP_NAMES.size);
  let by = 0;
  const show = (amount: number): boolean => {
    const sized = amount === 0 ? thing : sizeThing(thing, face, amount);
    return sized !== null && drag.update((map) => (amount === 0 ? map : withThings(map, [sized])));
  };
  return {
    move: ({ ray, ...rest }) => {
      const reach = reachAlong(ray, at, way);
      if (reach === null) return;
      const grid = gridFor({ ray, ...rest });
      const wanted = yaw === 0 ? slide(from, reach - start, grid) : slide(from, (reach - start) * outward, grid) * outward;
      if (wanted === by) return;
      const next = furthest(wanted, grid ?? FREE_STEP, show);
      show(next);
      by = next;
    },
    end: drag.end,
    cancel: drag.cancel,
    note: () => sizeText({ min: [0, 0, 0], max: add(subtract(box.max, box.min), scale(unitAlong(axis), by * outward)) }),
  };
}

/** A dot on each side of one thing that has sides. */
export const sizeHandles: HandleSource = (context) => {
  const { editor, camera } = context;
  const [thing, ...others] = editor.movable();
  const own = thing === undefined || others.length > 0 || editor.selection.size > 1 ? null : boxOf(thing);
  if (thing === undefined || own === null) return [];
  const middle = middleOf(own.box);
  const centre = camera.project(middle);
  if (centre === null) return [];
  const turn = turnerOf(own.yaw);
  return FACES.flatMap((face): Handle[] => {
    const { axis, side } = face;
    const half = (own.box.max[axis] - own.box.min[axis]) / 2;
    const way = turn(unitAlong(axis));
    const out = side === 'max' ? 1 : -1;
    const at = add(middle, scale(way, half * out));
    const spot = camera.project(at);
    if (spot === null || gapBetween(spot, centre) < HANDLE.leastSide) return [];
    const toEye = camera.isFlat ? scale(camera.axes().ahead, -1) : subtract(camera.position, at);
    const isSeen = dot(toEye, way) * out > 0;
    const colour = COLOURS.axes[axis];
    return [{
      id: `size-${axis}-${side}`,
      name: TOOL_TEXT.size,
      cursor: 'move',
      // Where two are close, the one on this side of the box wins.
      rank: HANDLE_RANK.side - (isSeen ? 0 : 0.5),
      distance: (pointer) => gapBetween(pointer, spot),
      draw: (pen, isHot) => pen.dot(spot, HANDLE.dot - (isSeen || isHot ? 0 : 1.5), colour, isHot),
      grab: (pointer) => startSize(context, thing, own, face, at, way, pointer),
    }];
  });
};
