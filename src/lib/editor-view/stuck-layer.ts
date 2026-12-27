import type { Stuck } from '../../check/check.types';
import { perEditor } from '../editor/per-editor';
import { boundsOf } from '../geometry/convex';
import type { Box, Point } from '../geometry/geometry.types';
import { STUCK_MARK, STUCK_ROOM } from './stuck-layer.config';
import type { Pen } from './pen';
import type { Layer } from './tool.types';
import { COLOURS } from './view.config';

/** Where the check of the open map got no further. The panel writes it, and the picture shows it. */
export const stuckPlaces = perEditor((): { list: readonly Stuck[] } => ({ list: [] }));

/** The box around a place and the way to the next. Null when nobody knows where it was. */
export function boxOfStuck({ from, to }: Stuck): Box | null {
  const points = [from, to].filter((point) => point !== null);
  if (points.length === 0) return null;
  const { min: [left, bottom, front], max: [right, top, back] } = boundsOf(points);
  return { min: [left - STUCK_ROOM, bottom, front - STUCK_ROOM], max: [right + STUCK_ROOM, top + STUCK_ROOM, back + STUCK_ROOM] };
}

function mark(pen: Pen, at: Point, name: string, side: -1 | 1): void {
  const spot = pen.camera.project(at);
  if (spot === null) return;
  const { colour, dot, gap } = STUCK_MARK;
  pen.dot(spot, dot, colour, true);
  pen.tag({ x: spot.x, y: spot.y + gap * side }, name, { colour, isSolid: true }, true);
}

/** The last place the bot got to and where it wanted to go, also through walls. */
export const stuckLayer: Layer = {
  id: 'stuck',
  draw: (pen, { editor, camera }) => {
    const { colour, width, rim, dash } = STUCK_MARK;
    for (const { from, to } of stuckPlaces(editor).list) {
      if (from !== null && to !== null) {
        pen.line(from, to, { colour: COLOURS.paper, width: rim, cover: 0.85 });
        pen.line(from, to, { colour, width, dash });
      }
      // Each name goes to its own side, so that none lies on the line.
      const isBelow = from === null || to === null || (camera.project(from)?.y ?? 0) >= (camera.project(to)?.y ?? 0);
      if (from !== null) mark(pen, from, STUCK_MARK.from, isBelow ? 1 : -1);
      if (to !== null) mark(pen, to, STUCK_MARK.to, isBelow ? -1 : 1);
    }
  },
};
