# The editor

`cs-movement-course/editor` has one function, `startEditor({ store, open?, parent?, onOpen? })`. It shows the map with the id `open`, or the first one in the store, and saves through the [`MapStore`](../src/lib/map-store/map-store.types.ts). In a project it opens by itself, see [project.md](project.md). `onOpen` hears the id of each map that comes on the page, and the workshop puts it in the address. In this repository `npm run dev` has it at `/?edit=bhop`, on any map in `fixtures/maps`, with a store that lives in the browser tab. `?edit=new-bhop`, `new-surf` and `new-kz` start small, `?edit=1000` is large, `?edit=none` and `?edit=broken` show what happens then.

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
| Another use of the mouse | `ToolFactory` | Drawing the box of a zone (`zone-tool.ts`), measuring |
| Something always drawn over the map | `Layer` | Marks on what has a warning (`warning-layer.ts`) |
| Something with a key or a button | `Command` | Rows and copies |
| Something on the page | `PanelSource` | The list of maps, the stages (`panels.ts`) |

A command is in the help by itself. A tool is taken in hand with `viewport.tools.use(id)`, and `use()` goes back to selecting. One with `isInBar: false` has no button at the top, because something else starts it.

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

## Zones, stages, maps and first steps

**Drawing zones.** Start, stage, finish and reset in the palette are tools: one drag draws the floor, and the height comes by itself. A click covers a whole block. A box drawn on a block snaps to its edges. In the views from the front and the side, the drag goes from the bottom to the top. Dragging a tile into the map still drops a zone of the usual size. `zone-box.ts` has the sums, `zone-tool.ts` the hand.

**Stages.** The map begins with stage 1, which has no zone. The stage zones are 2, 3 and so on, in the order of the file. A new stage is the last one. Its spawn goes on the floor closest to its middle and looks toward the finish, or away from the stage before when the finish lies behind. Moving a stage does not move its spawn. To move both, select both.

**Zones in the picture.** Zones colour what is behind them once, however many lie on top of each other, and not at all from the inside. Names behind walls are left out in 3D unless they are selected. N hides zones and names. What is selected still shows.

**Warnings.** `MapWarnings` runs `warningsOf` a moment after the last change and never during a drag. Where that takes long, it waits longer before the next look. Warnings never stop saving or playing.

**Maps.** `MapShelf` makes, copies, renames and deletes maps through the `MapStore`. Before any of that, the open map is saved. If that fails, it stays open. A new title also renames the file, with a number behind it when the name is taken. Deleted maps go to `maps/.trash`.

**First steps.** The card shows on a map with at most four parts, until its steps were done or skipped once. The browser remembers that in localStorage.

**Playing.** P and the Play button start at the spawn, Shift P where the camera is. "Play from this stage" starts in a stage as if the ones before were done, so a fall goes back to it. In a map with stages and no finish, the clock does not run, and a fall goes back to the spawn.

**Text.** T, or a text tile, writes on the floor or the wall that is clicked. A double click on text in the picture changes it.

## Trying it

`npm run e2e:editor` starts Chromium, Firefox and WebKit. In each it builds a course with mouse and keyboard, breaks files, and makes a small bhop, surf and KZ map from "New map" on. It plays all four to the finish, and in Chromium it measures a drag in a map of 1,000 parts. The WebKit of Playwright does not give the mouse to a page, so nothing is played there. A folder after `--` keeps the pictures, and `--browsers` picks browsers: `npm run e2e:editor -- shots --browsers firefox`.
