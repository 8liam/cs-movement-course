import { warnedKeys } from '../editor/map-warnings';
import { thingsOf } from '../editor/things';
import { isOnCanvas, nameSpot } from './base-layers';
import { outlineOf } from './outline';
import type { Layer } from './tool.types';
import { WARNING_MARK } from './warning-layer.config';

/** A mark and a dashed outline on everything that is worth a look. Also through walls: often the trouble is inside one. */
export const warningLayer: Layer = {
  id: 'warnings',
  draw: (pen, { editor, camera }) => {
    const { colour, sign, above, most, width, dash } = WARNING_MARK;
    const things = thingsOf(editor.map);
    for (const key of [...warnedKeys(editor)].slice(0, most)) {
      const thing = things.get(key);
      if (thing === undefined || editor.hidden.has(key)) continue;
      const spot = camera.project(nameSpot(thing));
      if (!editor.selection.has(key)) pen.lines(outlineOf(thing), { colour, width, dash });
      if (spot !== null && isOnCanvas(spot, camera.size)) pen.tag({ x: spot.x, y: spot.y - above }, sign, { colour, isSolid: true }, true);
    }
  },
};
