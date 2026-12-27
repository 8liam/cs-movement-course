import { laidPart } from '../editor/bounds';
import type { Thing } from '../editor/editor.types';
import type { Point } from '../geometry/geometry.types';
import { dot, subtract } from '../geometry/vector';
import type { EditorCamera } from './camera';
import { spotsOf } from './handle-shapes';
import { outlineOf } from './outline';
import type { Pen } from './pen';
import { COLOURS, GHOST } from './view.config';

function isSeen(camera: EditorCamera, normal: Point, on: Point): boolean {
  return camera.isFlat ? dot(normal, camera.axes().ahead) < 0 : dot(normal, subtract(camera.position, on)) > 0;
}

/** Draws things that are not in the map yet, see-through, over everything that is. */
export function drawGhosts(pen: Pen, things: readonly Thing[]): void {
  const { camera } = pen;
  for (const thing of things.slice(0, GHOST.mostFilled)) {
    if (thing.kind !== 'part') continue;
    const { laid: { solids, ladders, water } } = laidPart(thing.item);
    for (const { normal, points } of [...solids, ...ladders, ...water].flatMap(({ faces }) => faces)) {
      const [on] = points;
      const spots = on !== undefined && isSeen(camera, normal, on) ? spotsOf(camera, points) : null;
      if (spots !== null) pen.area(spots, COLOURS.selected, GHOST.cover);
    }
  }
  pen.lines(things.flatMap(outlineOf), { colour: COLOURS.selected, width: GHOST.width, dash: GHOST.dash });
}
