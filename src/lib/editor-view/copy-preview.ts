import { boundsOfAll, middleOf } from '../editor/bounds';
import { copyDesk } from '../editor/copy-plan';
import { thingsIn } from '../editor/commands';
import { plusPoint, slide } from '../editor/exact';
import type { Point } from '../geometry/geometry.types';
import { COPY_VIEW_TEXT } from './copy-preview.config';
import { drawGhosts } from './ghost';
import { gapBetween } from './handle-shapes';
import { onPlane, planeFor } from './moving';
import { movedText } from './numbers';
import type { Handle, HandleSource, Layer } from './tool.types';
import { COLOURS, HANDLE, HANDLE_RANK } from './view.config';

/** The row that is being planned, before it is in the map. */
export const copyLayer: Layer = {
  id: 'copies',
  draw: (pen, { editor }) => {
    const { ghosts } = copyDesk(editor);
    if (ghosts.length > 0) drawGhosts(pen, ghosts);
  },
};

/** A dot on the first copy. The others follow it. */
export const copyHandles: HandleSource = (context) => {
  const { editor, camera, gridFor } = context;
  const desk = copyDesk(editor);
  const { plan, items } = desk;
  const box = plan === null || items === null ? null : boundsOfAll(thingsIn(items));
  if (plan === null || box === null) return [];
  const on = plusPoint(middleOf(box), plan.by);
  const spot = camera.project(on);
  if (spot === null) return [];
  const handle: Handle = {
    id: 'copy-step',
    name: COPY_VIEW_TEXT.pull,
    label: COPY_VIEW_TEXT.label,
    cursor: 'move',
    rank: HANDLE_RANK.corner + 1,
    distance: (pointer) => gapBetween(pointer, spot),
    draw: (pen, isHot) => pen.dot(spot, HANDLE.dot + 1, COLOURS.shape, isHot),
    grab: (start) => {
      const wantedBy = onPlane(start, on, planeFor(camera, start.ray.along));
      let by = plan.by;
      return {
        move: (pointer) => {
          const wanted = wantedBy(pointer);
          if (wanted === null) return;
          const grid = gridFor(pointer);
          const next: Point = [slide(plan.by[0], wanted[0], grid), slide(plan.by[1], wanted[1], grid), slide(plan.by[2], wanted[2], grid)];
          by = plusPoint(plan.by, next);
          // The count or the turn may have been typed since.
          desk.set({ ...(desk.plan ?? plan), by });
        },
        end: () => undefined,
        cancel: () => desk.set(plan),
        note: () => `${COPY_VIEW_TEXT.label} ${movedText(by)}`,
      };
    },
  };
  return [handle];
};
