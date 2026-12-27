# The editor

`cs-movement-course/editor` has one function, `startEditor({ store, open?, parent? })`. It shows the map with the id `open`, or the first one in the store, and saves through the [`MapStore`](../src/lib/map-store/map-store.types.ts). In a project it opens by itself, see [project.md](project.md). In this repository `npm run dev` has it at `/?edit=bhop`, on any map in `fixtures/maps`, with a store that lives in the browser tab. `?edit=new-bhop`, `new-surf` and `new-kz` start small, `?edit=1000` is large, `?edit=none` and `?edit=broken` show what happens then.

## How it is built

| Folder | What it does | Needs |
| --- | --- | --- |
| `src/lib/editor` | The map that is being edited, and every change to it | Nothing. Runs in Node |
| `src/lib/editor-view` | The picture, the camera, the mouse, playing | three.js |
| `src/components/editor` | The panels around it, one folder each | The DOM |
| `src/editor` | Puts it all on a page: keys, commands, files | All of the above |

`MapEditor` holds the map. A map never changes, a change makes a new one:

- `editor.change(label, edit)` is one step of undo. `edit` gets the map and gives the next one, or a message that says why not.
- `editor.startDrag(label)` is for a hand that moves. `update` gets the map from before the drag every time, so nothing adds up. `end` makes one step of it, `cancel` puts it back.

Both refuse a map that `readMap` would refuse. A drag then stays at the last one that was fine. So whatever is in the editor can be saved, and `any-edit.test.ts` tries that with random edits.

Sums go through `exact.ts`, which adds what is written: 0.1 and 0.2 make 0.3. Only what a hand does is put on the grid. What is typed stays as it is.

The picture is only drawn when something changed. `LiveMap` gives the renderer the parts that are new, and it builds those again. Shadows wait until a drag ends.

Playing builds the room from the map and runs it with the game's own `LiveRun`, input and HUD.

`SaveKeeper` saves a moment after the last change. What is not saved is also in localStorage, by map. When the file was changed outside and there is work here, the person chooses.

## Adding to it

Everything is a list in [`src/editor/extensions.ts`](../src/editor/extensions.ts). Write a file, and put it in there. The types are in [`tool.types.ts`](../src/lib/editor-view/tool.types.ts) and [`extensions.types.ts`](../src/editor/extensions.types.ts).

| To add | Write a | For example |
| --- | --- | --- |
| Something to grab on what is selected | `HandleSource` | `ramp-handles.ts`, `hole-handles.ts` |
| Another use of the mouse | `ToolFactory` | `measure-tool.ts`, `corner-tool.ts`, drawing the box of a zone |
| Something always drawn over the map | `Layer` | `copy-preview.ts`, warnings |
| Something with a key or a button | `Command` | The next ramp |
| Something on the page | `PanelSource` | Rows and copies, a list of maps |

A command is in the help by itself. A tool is taken in hand with `useTool(id)` of the `ToolContext`, and `useTool()` goes back to selecting. A tool may have `start` and `stop` for when it is taken and put away. A panel with the place `above` stands over the fields of what is selected.

A handle can have a `label`, one or two words beside the pointer that rests on it. While it is pulled, `note` says what the number is now, on as many lines as it needs. When `update` of a drag gives false, `drag.problem` says why.

This handle pulls the height of a column:

```ts
import type { Point } from '../geometry/geometry.types';
import { plusPoint, slide } from '../editor/exact';
import { withThings } from '../editor/things';
import { gapBetween } from './handle-shapes';
import { alongAxis } from './moving';
import type { HandleSource } from './tool.types';
import { COLOURS } from './view.config';

const UP: Point = [0, 1, 0];

export const columnHeight: HandleSource = (context) => {
  const { editor, camera, gridFor } = context;
  const [thing, another] = editor.movable();
  if (another !== undefined || thing?.kind !== 'part' || thing.item.type !== 'column') return [];
  const { item } = thing;
  const top = plusPoint(item.at, [0, item.height, 0]);
  const spot = camera.project(top);
  if (spot === null) return [];
  return [{
    id: 'column-height',
    name: 'Pull the height',
    label: 'Height',
    rank: 5,
    distance: (pointer) => gapBetween(pointer, spot),
    draw: (pen, isHot) => pen.dot(spot, 5, COLOURS.shape, isHot),
    grab: (from) => {
      const drag = editor.startDrag('Height');
      const pulled = alongAxis(from, top, UP);
      return {
        move: (pointer) => {
          const by = pulled(pointer);
          if (by === null) return;
          const height = item.height + slide(top[1], by[1], gridFor(pointer));
          drag.update((map) => withThings(map, [{ kind: 'part', item: { ...item, height } }]));
        },
        end: drag.end,
        cancel: drag.cancel,
      };
    },
  }];
};
```

New fields of the format need a line in `fields.config.ts`. A test fails when one is missing.

## Exact parts

Everything that a hand can pull can be typed as well, on the right. Alt turns the grid off while pulling.

| For | With the mouse | Key |
| --- | --- | --- |
| A ramp | Arrows for its length, fall, width, steepness and back. The dot at the end of the ridge bends it, the one on dashes tilts the end, and the arrow at the start turns it | |
| The next ramp | | N, or Shift+N with the same bend |
| A free shape | Corners, edges and sides, after the button Corners | C, V for a new corner, Del |
| A window | Dots on the hole. The one inside moves all of it | |
| Rows and circles | The dot on the first copy pulls the step | K |
| A distance | Click or drag from one point to another | T |

An arrow hides when it would point at the eye. The tilt of the end shows from the side, the bend and the direction from above.

A pull stops where the format does, and the note says why: a sharp bend needs length, and a hole stays in its wall. The rules are those of `src/lib/room/ramp.ts`, asked by `ramp-numbers.ts`. A ramp that bends to the side players ride on is allowed, and the note warns.

The next ramp begins where `layRamp` ends the one before it, runs the same way and goes on with its last fall. That is seldom a whole number after a bend, and the file keeps all digits of it.

Corners are numbered as they are in the file. A turned shape turns around the middle of its box, so `hull-shape.ts` shifts the numbers of all corners when one moves, and the others stay where they stand in the map.

Copies are one step of undo, however many there are. Their step is added as it is written, so ten times 0.1 is 1. Measuring gives distances, and says nothing about jumps.

`rebuild.test.ts` builds `surf-orbit` again from a map with nothing in it. Lengths, falls, bends, directions and holes are pulled with the real handles, and places, sizes and words are typed. The outcome has the same hash as the original.

## Trying it

`npm run e2e:editor` opens a browser, builds a course with mouse and keyboard, plays it to the finish, breaks files, surfs a chain of bent ramps, pulls corners and holes, and measures a drag in a map of 1,000 parts. A folder after `--` keeps the pictures: `npm run e2e:editor -- shots`.
