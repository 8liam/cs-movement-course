import type { Point } from '../geometry/geometry.types';
import { add, scale } from '../geometry/vector';
import type { Axis } from '../editor/editor.types';
import { distanceToLine, isInside } from './aim';
import { centreOf, drawArrow, gapBetween, pastTip, spotsOf, unitAlong } from './handle-shapes';
import type { Centre } from './handle-shapes';
import { alongAxis, onPlane, startMove } from './moving';
import type { Dragging, Handle, HandleSource, Pointer, ToolContext } from './tool.types';
import { AXIS_LETTERS, COLOURS, HANDLE, HANDLE_RANK, TOOL_TEXT } from './view.config';

const AXES = [0, 1, 2] as const satisfies readonly Axis[];
/** An arrow that points at the eye is too short to pull. */
const LEAST_ARROW = 0.35;

/** Begins to move what is selected, or a part of it. `wantedBy` says how far the pointer went. */
export type StartMove = (wantedBy: (pointer: Pointer) => Point | null) => Dragging;

function arrow(context: ToolContext, { at, half, units }: Centre, axis: Axis, start: StartMove): Handle | null {
  const { camera } = context;
  const way = unitAlong(axis);
  const side = Math.min(half[axis], HANDLE.mostSide * camera.size.height * units);
  const from = side + HANDLE.arrowGap * units;
  const ends = spotsOf(camera, [add(at, scale(way, from)), add(at, scale(way, from + HANDLE.arrowLength * units))]);
  const [tail, tip] = ends ?? [];
  if (tail === undefined || tip === undefined) return null;
  const length = gapBetween(tail, tip);
  if (length < HANDLE.arrowLength * LEAST_ARROW) return null;
  const colour = COLOURS.axes[axis];
  const name = AXIS_LETTERS[axis];
  return {
    id: `move-${axis}`,
    name: TOOL_TEXT.moveAxis(name),
    cursor: 'move',
    rank: HANDLE_RANK.arrow,
    distance: (spot) => distanceToLine(spot, tail, tip),
    draw: (pen, isHot) => {
      drawArrow(pen, tail, tip, colour, isHot);
      pen.letter(pastTip(tail, tip, 14), name, colour);
    },
    grab: (pointer) => start(alongAxis(pointer, at, way)),
  };
}

/** A square between two arrows, that moves along both of them. */
function plane(context: ToolContext, { at, units }: Centre, axis: Axis, start: StartMove): Handle | null {
  const { camera } = context;
  const { ahead } = camera.axes();
  // One that is seen from the side is only a line.
  if (Math.abs(ahead[axis]) < (camera.isFlat ? 0.5 : 0.2)) return null;
  const [a = 0, b = 1] = AXES.filter((other) => other !== axis);
  const corner = (along: number, across: number): readonly [number, number, number] =>
    add(at, add(scale(unitAlong(a), along * units), scale(unitAlong(b), across * units)));
  const { planeFrom: near, planeTo: far } = HANDLE;
  const square = spotsOf(camera, [corner(near, near), corner(far, near), corner(far, far), corner(near, far)]);
  if (square === null) return null;
  const colour = COLOURS.axes[axis];
  return {
    id: `plane-${axis}`,
    name: TOOL_TEXT.movePlane(`${AXIS_LETTERS[a]} and ${AXIS_LETTERS[b]}`),
    cursor: 'move',
    rank: HANDLE_RANK.plane,
    distance: (spot) => (isInside(spot, square) ? 0 : Infinity),
    draw: (pen, isHot) => {
      pen.area(square, colour, isHot ? 0.75 : 0.3);
      pen.path(square, { colour }, true);
    },
    grab: (pointer) => start(onPlane(pointer, at, unitAlong(axis))),
  };
}

/** Three arrows and three squares around a point. */
export function movesAround(context: ToolContext, centre: Centre, start: StartMove): readonly Handle[] {
  return AXES.flatMap((axis) => [plane(context, centre, axis, start), arrow(context, centre, axis, start)].filter((handle) => handle !== null));
}

/** Those that move what is selected. */
export const moveHandles: HandleSource = (context) => {
  const centre = centreOf(context);
  return centre === null ? [] : movesAround(context, centre, (wantedBy) => startMove(context, wantedBy));
};
