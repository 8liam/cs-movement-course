import type { Point } from '../geometry/geometry.types';
import { add } from '../geometry/vector';
import { boundsOfAll } from '../editor/bounds';
import type { Thing } from '../editor/editor.types';
import { slide, tidy } from '../editor/exact';
import { withThings } from '../editor/things';
import { pivotOf, turnThing } from '../editor/turn-thing';
import { distanceToLine, meetPlane } from './aim';
import type { Spot } from './camera';
import { centreOf } from './handle-shapes';
import { plain } from './numbers';
import type { Dragging, HandleSource, Pointer, ToolContext } from './tool.types';
import { COLOURS, HANDLE, HANDLE_RANK, QUARTER, RING_CORNERS, STEP_NAMES, TOOL_TEXT, TURN_STEP } from './view.config';

const UP: Point = [0, 1, 0];
const DEGREES = 180 / Math.PI;
/** Seen flatter than this the ring is a line, and nobody can tell how far it turns. */
const LEAST_SLOPE = 0.12;
/** Decimals of an angle that is not in steps. */
const FREE_PLACES = 1;

function yawOf(thing: Thing | undefined): number {
  return thing !== undefined && 'yaw' in thing.item ? (thing.item.yaw ?? 0) : 0;
}

/** Degrees to the left from north, or null when the pointer is not on the ground. */
function angleAt({ ray }: Pointer, pivot: Point): number | null {
  const at = meetPlane(ray, pivot, UP);
  return at === null ? null : Math.atan2(pivot[0] - at[0], pivot[2] - at[2]) * DEGREES;
}

function startTurn({ editor }: ToolContext, pivot: Point, pointer: Pointer): Dragging {
  const things = editor.movable();
  // One thing stops at round angles of its own. Several turn by round angles.
  const from = things.length === 1 ? yawOf(things[0]) : 0;
  const step = things.some(({ kind }) => kind === 'zone') ? QUARTER : TURN_STEP;
  const drag = editor.startDrag(STEP_NAMES.turn);
  let last = angleAt(pointer, pivot) ?? 0;
  /** All the way of the hand, also more than one round. */
  let way = 0;
  let by = 0;
  return {
    move: (now) => {
      const angle = angleAt(now, pivot);
      if (angle === null) return;
      way += ((angle - last + 540) % 360) - 180;
      last = angle;
      const isFree = now.isFree && step !== QUARTER;
      const next = isFree ? tidy(way, FREE_PLACES) : slide(from, way, step);
      if (next === by) return;
      if (drag.update((map) => (next === 0 ? map : withThings(map, things.map((thing) => turnThing(thing, next, pivot)))))) by = next;
    },
    end: drag.end,
    cancel: drag.cancel,
    note: () => `${by > 0 ? '+' : ''}${plain(by)}°`,
  };
}

/** A ring on the ground around what is selected. */
export const turnHandles: HandleSource = (context) => {
  const { editor, camera } = context;
  const centre = centreOf(context);
  const box = boundsOfAll(editor.movable());
  if (centre === null || box === null || Math.abs(camera.axes().ahead[1]) < LEAST_SLOPE) return [];
  const radius = HANDLE.ring * centre.units;
  const corners: Spot[] = [];
  for (let index = 0; index < RING_CORNERS; index++) {
    const angle = (index / RING_CORNERS) * Math.PI * 2;
    const spot = camera.project(add(centre.at, [Math.cos(angle) * radius, 0, Math.sin(angle) * radius]));
    if (spot === null) return [];
    corners.push(spot);
  }
  const hasZone = editor.movable().some(({ kind }) => kind === 'zone');
  return [{
    id: 'turn',
    name: hasZone ? TOOL_TEXT.turnZones : TOOL_TEXT.turn,
    cursor: 'grab',
    rank: HANDLE_RANK.ring,
    distance: (spot) => corners.reduce((least, corner, index) => Math.min(least, distanceToLine(spot, corner, corners[(index + 1) % corners.length] ?? corner)), Infinity),
    draw: (pen, isHot) => pen.path(corners, { colour: COLOURS.axes[1], width: isHot ? 4 : 2, cover: isHot ? 1 : 0.65 }, true),
    grab: (pointer) => startTurn(context, pivotOf(box), pointer),
  }];
};
