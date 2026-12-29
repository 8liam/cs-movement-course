import { add } from '../geometry/vector';
import { middleOf } from '../editor/bounds';
import { movePart } from '../editor/move-thing';
import { platformClock } from '../editor/platform-clock';
import { platformsIn } from '../editor/mover-shape';
import { WAY_LOOK } from './mover-handles.config';
import { outlineOf } from './outline';
import type { Layer } from './tool.types';
import { COLOURS } from './view.config';

/** The way of every platform, and where it ends. While they move, also where they are built. */
export const wayLayer: Layer = {
  id: 'ways',
  draw: (pen, { editor }) => {
    const { map, hidden, selection } = editor;
    const isAway = platformClock(editor).seconds > 0;
    for (const part of platformsIn(map.parts).filter(({ id }) => !hidden.has(id)).slice(0, WAY_LOOK.most)) {
      const isSelected = selection.has(part.id);
      const cover = isSelected ? WAY_LOOK.isSelected : WAY_LOOK.isNot;
      const look = { colour: COLOURS.selected, width: WAY_LOOK.width, dash: WAY_LOOK.dash };
      const middle = middleOf(part);
      pen.line(middle, add(middle, part.travel), { ...look, cover });
      pen.lines(outlineOf({ kind: 'part', item: movePart(part, part.travel) }), { ...look, cover: cover * WAY_LOOK.end });
      if (isAway && !isSelected) pen.lines(outlineOf({ kind: 'part', item: part }), { ...look, cover: cover * WAY_LOOK.end });
    }
  },
};
