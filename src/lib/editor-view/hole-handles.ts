import type { Point } from '../geometry/geometry.types';
import { dot, subtract } from '../geometry/vector';
import { middleOf } from '../editor/bounds';
import { WHOLE_HOLE, onWall, pullHole, wallWays } from '../editor/hole-shape';
import type { HoleGrip, WindowPart } from '../editor/hole-shape';
import { plainReason } from '../editor/reason';
import { withThings } from '../editor/things';
import { meetPlane } from './aim';
import type { Projected } from './camera';
import { HOLE_GRIPS, HOLE_ROOM, HOLE_TEXT, LEAST_HOLE, WHOLE_AT } from './hole-handles.config';
import { gapBetween } from './handle-shapes';
import { plain } from './numbers';
import type { Dragging, Handle, HandleSource, Pointer, ToolContext } from './tool.types';
import { COLOURS, HANDLE, HANDLE_RANK } from './view.config';

/** A wall that is looked at along itself shows no hole to pull. */
const LEAST_FACING = 0.1;

/** From one end to the other, where -1 is the first and 1 the last. */
function sideAt(low: number, high: number, side: number): number {
  return low + ((high - low) * (side + 1)) / 2;
}

function placeOf({ hole: { min, max } }: WindowPart, [across, up]: HoleGrip): readonly [number, number] {
  return [sideAt(min[0], max[0], across), sideAt(min[1], max[1], up)];
}

function startHole({ editor, gridFor }: ToolContext, part: WindowPart, grip: HoleGrip | typeof WHOLE_HOLE, on: Point, start: Pointer): Dragging {
  const { across, through } = wallWays(part);
  const from = meetPlane(start.ray, on, through) ?? on;
  const drag = editor.startDrag(HOLE_TEXT.step);
  let now = part;
  let why: string | null = null;
  return {
    move: (pointer) => {
      const at = meetPlane(pointer.ray, on, through);
      if (at === null) return;
      const way = subtract(at, from);
      const grid = gridFor(pointer);
      const next = pullHole(part, grip, [dot(way, across), way[1]], grid, grid ?? LEAST_HOLE);
      const isStill = (['min', 'max'] as const).every((end) => next.hole[end].every((value, index) => value === part.hole[end][index]));
      why = null;
      if (drag.update((map) => (isStill ? map : withThings(map, [{ kind: 'part', item: next }])))) now = next;
      else why = drag.problem === null ? null : plainReason(drag.problem, part);
    },
    end: drag.end,
    cancel: drag.cancel,
    note: () => {
      const { min, max } = now.hole;
      const size = HOLE_TEXT.size(plain(max[0] - min[0]), plain(max[1] - min[1]));
      return [size, HOLE_TEXT.place(plain(min[0]), plain(min[1])), ...(why === null ? [] : [why])].join('\n');
    },
  };
}

/** The edges and corners of the hole in one wall, and a place to hold all of it. */
export const holeHandles: HandleSource = (context) => {
  const { editor, camera } = context;
  const [thing, another] = editor.movable();
  if (another !== undefined || editor.selection.size > 1 || thing?.kind !== 'part' || thing.item.type !== 'window') return [];
  const { item: part } = thing;
  const { through } = wallWays(part);
  const toEye: Point = camera.isFlat ? subtract([0, 0, 0], camera.axes().ahead) : subtract(camera.position, middleOf(part));
  const facing = dot(toEye, through) / Math.sqrt(dot(toEye, toEye));
  if (Math.abs(facing) < LEAST_FACING) return [];
  /** On the side of the wall that is seen. */
  const depth = facing > 0 ? 1 : 0;
  const taken: Projected[] = [];
  const handleAt = (grip: HoleGrip | typeof WHOLE_HOLE, place: readonly [number, number], name: string, label: string): Handle | null => {
    const on = onWall(part, place, depth);
    const spot = camera.project(on);
    if (spot === null || taken.some((other) => gapBetween(other, spot) < HOLE_ROOM)) return null;
    taken.push(spot);
    return {
      id: `hole-${String(grip)}`,
      name,
      label,
      cursor: 'move',
      rank: HANDLE_RANK.corner,
      distance: (pointer) => gapBetween(pointer, spot),
      draw: (pen, isHot) => pen.dot(spot, HANDLE.dot, COLOURS.shape, isHot),
      grab: (pointer) => startHole(context, part, grip, on, pointer),
    };
  };
  // Corners first: where there is little room, they do what the edges do.
  const grips = HOLE_GRIPS.toSorted((a, b) => Math.abs(b[0]) + Math.abs(b[1]) - Math.abs(a[0]) - Math.abs(a[1]));
  const [left, bottom] = part.hole.min;
  const [right, top] = part.hole.max;
  return [
    ...grips.map((grip) => {
      const isCorner = grip[0] !== 0 && grip[1] !== 0;
      return handleAt(grip, placeOf(part, grip), isCorner ? HOLE_TEXT.corner : HOLE_TEXT.edge, isCorner ? HOLE_TEXT.cornerLabel : HOLE_TEXT.edgeLabel);
    }),
    handleAt(WHOLE_HOLE, [(left + right) / 2, bottom + (top - bottom) * WHOLE_AT], HOLE_TEXT.whole, HOLE_TEXT.wholeLabel),
  ].filter((handle) => handle !== null);
};
