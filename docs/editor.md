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
| Something to grab on what is selected | `HandleSource` | The length and the bend of a ramp, the corners of a free shape |
| Another use of the mouse | `ToolFactory` | Drawing the box of a zone, measuring |
| Something always drawn over the map | `Layer` | Warnings |
| Something with a key or a button | `Command` | Rows and copies |
| Something on the page | `PanelSource` | A list of maps |

A command is in the help by itself. A tool is taken in hand with `viewport.tools.use(id)`, and `use()` goes back to selecting.

This handle pulls the length of a ramp:

```ts
import { add, scale } from '../geometry/vector';
import { withThings } from '../editor/things';
import { snap } from '../editor/exact';
import { aheadOf } from '../editor/new-items';
import { gapBetween } from './handle-shapes';
import { alongAxis } from './moving';
import type { HandleSource } from './tool.types';
import { COLOURS } from './view.config';

export const rampLength: HandleSource = (context) => {
  const { editor, camera, gridFor } = context;
  const [thing, another] = editor.movable();
  if (another !== undefined || thing?.kind !== 'part' || thing.item.type !== 'ramp') return [];
  const { item } = thing;
  const ahead = aheadOf(item.yaw ?? 0);
  const end = add(item.at, scale(ahead, item.length));
  const spot = camera.project(end);
  if (spot === null) return [];
  return [{
    id: 'ramp-length',
    name: 'Pull the length',
    rank: 5,
    distance: (pointer) => gapBetween(pointer, spot),
    draw: (pen, isHot) => pen.dot(spot, 5, COLOURS.selected, isHot),
    grab: (from) => {
      const drag = editor.startDrag('Length');
      const pulled = alongAxis(from, end, ahead);
      return {
        move: (pointer) => {
          const by = pulled(pointer);
          if (by === null) return;
          const wanted = item.length + by[0] * ahead[0] + by[2] * ahead[2];
          const length = snap(wanted, gridFor(pointer) ?? 0.001);
          drag.update((map) => withThings(map, [{ kind: 'part', item: { ...item, length } }]));
        },
        end: drag.end,
        cancel: drag.cancel,
      };
    },
  }];
};
```

New fields of the format need a line in `fields.config.ts`. A test fails when one is missing.

## Trying it

`npm run e2e:editor` opens a browser, builds a course with mouse and keyboard, plays it to the finish, breaks files, and measures a drag in a map of 1,000 parts. A folder after `--` keeps the pictures: `npm run e2e:editor -- shots`.
