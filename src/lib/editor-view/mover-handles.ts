import type { Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { dot, subtract } from '../geometry/vector';
import { middleOf } from '../editor/bounds';
import { minus, plusPoint, slide, stepTo } from '../editor/exact';
import { aimUp, moveEnd, platformSpeed } from '../editor/mover-shape';
import type { BoosterPart, PlatformPart } from '../editor/mover-shape';
import { plainReason } from '../editor/reason';
import { withThings } from '../editor/things';
import { pushOf } from '../map-file/lay-part';
import { distanceToLine, meetPlane } from './aim';
import { awayFrom, drawArrow, gapBetween } from './handle-shapes';
import { MOVER_HANDLE, MOVER_HINTS, MOVER_LABELS, MOVER_NOTES } from './mover-handles.config';
import { alongAxis, onPlane, planeFor } from './moving';
import { movedText, plain } from './numbers';
import type { Dragging, Handle, HandleSource, Pointer, ToolContext } from './tool.types';
import { COLOURS, HANDLE_RANK, LEAST_SLOPE, TURN_STEP } from './view.config';

const UP: Point = [0, 1, 0];
const DEGREES = 180 / Math.PI;

type Mover = PlatformPart | BoosterPart;

/** Pulls one number of a part. What does not go is refused, and the note says why. */
function startPull<Part extends Mover>({ editor }: ToolContext, part: Part, label: string, wanted: (pointer: Pointer) => Part | null, noteOf: (now: Part) => string): Dragging {
  const drag = editor.startDrag(label);
  let now = part;
  let why: string | null = null;
  return {
    move: (pointer) => {
      const next = wanted(pointer);
      if (next === null) return;
      const isTaken = drag.update((map) => withThings(map, [{ kind: 'part', item: next }]));
      if (isTaken) now = next;
      why = isTaken || drag.problem === null ? null : plainReason(drag.problem, part);
    },
    end: drag.end,
    cancel: drag.cancel,
    note: () => (why === null ? noteOf(now) : `${noteOf(now)}\n${why}`),
  };
}

function endHandles(context: ToolContext, part: PlatformPart): readonly Handle[] {
  const { camera, gridFor } = context;
  const end = plusPoint(middleOf(part), part.travel);
  const spot = camera.project(end);
  if (spot === null) return [];
  const pull = (label: string, wantedBy: (pointer: Pointer) => Point | null): Dragging => startPull(context, part, label, (pointer) => {
    const by = wantedBy(pointer);
    if (by === null) return null;
    const grid = gridFor(pointer);
    const { travel } = part;
    return moveEnd(part, [slide(travel[0], by[0], grid), slide(travel[1], by[1], grid), slide(travel[2], by[2], grid)]);
  }, (now) => `${movedText(now.travel)}\n${MOVER_NOTES.speed(plain(Math.round(platformSpeed(now))))}`);
  const point: Handle = {
    id: 'platform-end',
    name: MOVER_HINTS.end,
    label: MOVER_LABELS.end,
    cursor: 'move',
    rank: HANDLE_RANK.corner + 0.5,
    distance: (pointer) => gapBetween(pointer, spot),
    draw: (pen, isHot) => pen.dot(spot, MOVER_HANDLE.dot, COLOURS.shape, isHot),
    grab: (pointer) => pull(MOVER_LABELS.end, onPlane(pointer, end, planeFor(camera, pointer.ray.along))),
  };
  // On the ground there is no up. The other flat views have it already.
  const ends = camera.isFlat ? null : awayFrom(context, end, UP, MOVER_HANDLE.from, MOVER_HANDLE.to);
  const [tail, tip] = ends === null ? [null, null] : [camera.project(ends.tail), camera.project(ends.tip)];
  if (tail === null || tip === null) return [point];
  return [point, {
    id: 'platform-end-up',
    name: MOVER_HINTS.endUp,
    label: MOVER_LABELS.endUp,
    cursor: 'ns-resize',
    rank: HANDLE_RANK.corner,
    distance: (pointer) => distanceToLine(pointer, tail, tip),
    draw: (pen, isHot) => drawArrow(pen, tail, tip, COLOURS.shape, isHot),
    grab: (pointer) => pull(MOVER_LABELS.end, alongAxis(pointer, end, UP)),
  }];
}

/** An arrow the way it pushes. Its ring turns it around, and this one goes up and down. */
function aimHandle(context: ToolContext, part: BoosterPart): readonly Handle[] {
  const { camera, gridFor } = context;
  const middle = middleOf(part);
  const { yaw = 0, pitch = 0 } = part;
  const ends = awayFrom(context, middle, pushOf(part), 0, MOVER_HANDLE.aim);
  const [tail, tip] = ends === null ? [null, null] : [camera.project(ends.tail), camera.project(ends.tip)];
  if (tail === null || tip === null) return [];
  const [ahead, side] = [turnerOf(yaw)([0, 0, -1]), turnerOf(yaw)([1, 0, 0])];
  // Seen from the front or from behind, up and down is the only way to pull, and from above there is none.
  const eye = camera.isFlat ? camera.axes().ahead : subtract(middle, camera.position);
  const isSeen = Math.abs(dot(eye, side)) > LEAST_SLOPE * Math.hypot(...eye);
  return [{
    id: 'booster-aim',
    name: MOVER_HINTS.aim,
    label: MOVER_LABELS.aim,
    cursor: isSeen ? 'grab' : 'default',
    rank: HANDLE_RANK.corner,
    distance: (pointer) => (isSeen ? distanceToLine(pointer, tail, tip) : Infinity),
    draw: (pen, isHot) => drawArrow(pen, tail, tip, COLOURS.shape, isHot),
    grab: () => startPull(context, part, MOVER_LABELS.aim, (pointer) => {
      const at = meetPlane(pointer.ray, middle, side);
      if (at === null) return null;
      const way = subtract(at, middle);
      const [level, up] = [dot(way, ahead), way[1]];
      if (Math.hypot(level, up) < 1) return null;
      // Behind it a push would have to turn around, so there it stays straight up or down.
      const angle = level <= 0 ? Math.sign(up) * 90 : Math.atan2(up, level) * DEGREES;
      return aimUp(part, stepTo(pitch, angle, gridFor(pointer) === null ? null : TURN_STEP));
    }, (now) => MOVER_NOTES.pitch(plain(minus(now.pitch ?? 0, 0)))),
  }];
}

/** The end of the way of one platform, or where one booster pushes. */
export const moverHandles: HandleSource = (context) => {
  const { editor } = context;
  const [thing, another] = editor.movable();
  if (another !== undefined || editor.selection.size > 1 || thing?.kind !== 'part') return [];
  if (thing.item.type === 'platform') return endHandles(context, thing.item);
  return thing.item.type === 'booster' ? aimHandle(context, thing.item) : [];
};
