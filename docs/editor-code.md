# The code of the editor

For whoever changes the editor or puts it on a page of their own. How to build a map with it is in [editor.md](editor.md).

`cs-movement-course/editor` has one function, `startEditor({ store, open?, parent?, onOpen?, loadChecker?, leaderboard? })`. It shows the map with the id `open`, or the first one in the store, and saves through the [`MapStore`](../src/lib/map-store/map-store.types.ts). In a project it opens by itself, see [project.md](project.md). `onOpen` hears the id of each map that comes on the page, and the workshop puts it in the address. In this repository `npm run dev` has it at `/?edit=bhop`, on any map in `fixtures/maps`, with a store that lives in the browser tab. `?edit=new-bhop`, `new-surf` and `new-kz` start small, `?edit=1000` is large, `?edit=none` and `?edit=broken` show what happens then.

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

Playing builds the room from the map and runs it with the game's own `LiveRun`, input and HUD. A run from the spawn to the finish is kept, in the same place as those of the game.

`SaveKeeper` saves a moment after the last change. What is not saved is also in localStorage, one copy for each map and open page, so two tabs never throw away each other's. The page for a broken file keeps what is typed there the same way. Opening the map offers every copy that is left, the newest first. When the file was changed outside and there is work here, the person chooses.

## Adding to it

Everything is a list in [`src/editor/extensions.ts`](../src/editor/extensions.ts). Write a file, and put it in there. The types are in [`tool.types.ts`](../src/lib/editor-view/tool.types.ts) and [`extensions.types.ts`](../src/editor/extensions.types.ts).

| To add | Write a | For example |
| --- | --- | --- |
| Something to grab on what is selected | `HandleSource` | `ramp-handles.ts`, `hole-handles.ts` |
| Another use of the mouse | `ToolFactory` | `measure-tool.ts`, `corner-tool.ts`, `zone-tool.ts` |
| Something always drawn over the map | `Layer` | `copy-preview.ts`, `warning-layer.ts` |
| Something with a key or a button | `Command` | The next ramp |
| Something on the page | `PanelSource` | The list of maps, the stages (`panels.ts`), rows and copies (`build-panels.ts`) |

A command is in the help by itself. A tool is taken in hand with `useTool(id)` of the `ToolContext`, and `useTool()` goes back to selecting. A tool may have `start` and `stop` for when it is taken and put away. A panel with the place `above` stands over the fields of what is selected, `map` beside the name of the map, `finish` before Publish and Play, and `status` at the bottom. The help puts a command into the task that `HELP_TASKS` names for it, or at the end. One with `isInBar: false` has no button at the top, because something else starts it. A panel with `open` can be opened by a command, with `openPanel(id)` of the `Workbench`.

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
| A block, a wedge or a free shape | Corners, edges and sides, after the button Corners | C, V for a new corner, Del |
| A window | Dots on the hole. The one inside moves all of it | |
| Rows and circles | The dot on the first copy pulls the step | K |
| A distance | Click or drag from one point to another | G |

An arrow hides when it would point at the eye. The tilt of the end shows from the side, the bend and the direction from above.

A pull stops where the format does, and the note says why: a sharp bend needs length, and a hole stays in its wall. The rules are those of `src/lib/room/ramp.ts`, asked by `ramp-numbers.ts`. A ramp that bends to the side players ride on is allowed, and the note warns.

The next ramp begins where `layRamp` ends the one before it, runs the same way and goes on with its last fall. That is seldom a whole number after a bend, and the file keeps all digits of it. When the new ramp is not in view, the camera moves there without turning.

A field shows as many decimals as fit. While it is used, and as its title, it shows the number as it is in the file. Looking at it changes nothing.

The corner tool shows the corners of a block or a wedge too. The first change of one makes it a free shape, in the same step of undo. The button "Change to a free shape" does that without a change, for several at once. A block stays the same solid to the last bit. So does a wedge that is not turned or turned by quarters, but the order of its planes is another one, and so is the hash of the map. A wedge turned by anything else can differ in the last digits, below 0.00000000001 units, because the format sorts the corners of a free shape.

Corners are numbered as they are in the file. A turned shape turns around the middle of its box, so `hull-shape.ts` shifts the numbers of all corners when one moves, and the others stay where they stand in the map.

Copies are one step of undo, however many there are. Their step is added as it is written, so ten times 0.1 is 1. Measuring gives distances, and says nothing about jumps.

`rebuild.test.ts` builds `surf-orbit` again from a map with nothing in it. Lengths, falls, bends, directions and holes are pulled with the real handles, and places, sizes and words are typed. The outcome has the same hash as the original.

## Zones, stages, maps and first steps

**Drawing zones.** Start, stage, finish and reset in the palette are tools: one drag draws the floor, and the height comes by itself. A click covers a whole block. A box drawn on a block snaps to its edges. In the views from the front and the side, the drag goes from the bottom to the top. Dragging a tile into the map still drops a zone of the usual size. `zone-box.ts` has the sums, `zone-tool.ts` the hand.

**Stages.** The map begins with stage 1, which has no zone. The stage zones are 2, 3 and so on, in the order of the file. A new stage is the last one. Its spawn goes on the floor closest to its middle and looks toward the finish, or away from the stage before when the finish lies behind. Moving a stage takes its spawn along. The spawn can also be moved alone.

**Zones in the picture.** Zones colour what is behind them once, however many lie on top of each other, and not at all from the inside. Names behind walls are left out in 3D unless they are selected. Shift+Z hides zones and names. What is selected still shows.

**Warnings.** `MapWarnings` runs `warningsOf` a moment after the last change and never during a drag. Where that takes long, it waits longer before the next look. Warnings never stop saving or playing.

**Maps.** `MapShelf` makes, copies, renames and deletes maps through the `MapStore`. Before any of that, the open map is saved. If that fails, it stays open. A new title also renames the file, with a number behind it when the name is taken. Deleted maps go to `maps/.trash`.

**First steps.** The card shows on a map with at most four parts, until its steps were done or skipped once. The browser remembers that in localStorage.

**Playing.** P and the Play button start at the spawn, Shift P where the camera is. "Play from this stage" starts in a stage as if the ones before were done, so a fall goes back to it. In a map with stages and no finish, the clock does not run, and a fall goes back to the spawn.

**Text.** T, or a text tile, writes on the floor or the wall that is clicked. A double click on text in the picture changes it.

## Check map

The button "Check map" at the top, or B, says whether somebody has shown that the map can be finished. It never stops anyone from saving, playing or sharing.

| It says | When |
| --- | --- |
| Done by a player | Somebody finished this very map in this browser, in the game or in the editor. A try that began at a stage or at the camera does not count |
| Done by the bot | The search found a way within the limits of a hand. It takes the easiest one, so watching it also shows a skip that nobody meant |
| No way found | The search gave up. The picture shows how far it got and where it wanted to go. That does not mean that it can not be done |
| The map changed | There was an answer for the map before the last change |

`PersonCheck` in `src/lib/editor` keeps the answers by the hash of the map while the page is open. So undo brings an answer back, and a new title or text changes nothing. The hash is made a moment after a change and never during a drag. One check runs at a time, for the map as it was when it began, and leaving the map ends it. The first search takes at most 60 seconds, and each one after that has twice as long and another seed.

"How hard is it?" measures each stage along the run of the player. Without one the bot finds its way again and looks for easier ones from there. The panel shows easy, medium or hard and the count behind it, and no finer scale. A stage can also stay without a measure. What the words are worth is in [check.md](check.md#how-hard-it-is).

`check-card.ts` turns what is known into words and buttons, without a page. `RunWatch` shows a run in the editor with the `Watch` of the game.

The engine is the search from [check.md](check.md), in threads that start with a check and end with it. `startEditor` takes another `Checker` as `loadChecker`, or null for none. Without an engine there is no button until a player has finished the map. `?edit=new-bhop&checker=pretend` in the playground has one that plays with a script and makes up how hard it is. `checker=slow` is the same one, but takes a minute for each step.

## Publishing

`leaderboard` of `startEditor` is the repository that maps go to, as `owner/repository`. Without it there is no button and no key. In the playground it is `&board=8liam/cs-movement-maps` in the address.

`src/lib/publish` has the names, the addresses and the look at what is there. `publish-card.ts` turns that into words, without a page. [leaderboard.md](leaderboard.md#sending-a-map) says why it works as it does.

## Trying it

`npm run e2e:editor` starts Chromium, Firefox and WebKit. In each it builds a course with mouse and keyboard, breaks files, and builds a chain of bent ramps, a row of blocks, a free shape and a hole, makes a small bhop, surf and KZ map from "New map" on, asks whether a map can be done, with the real search and with an engine that pretends, and publishes maps, with every request to GitHub answered by the test. It plays the maps to the finish and surfs the chain, and in Chromium it measures a drag in a map of 1,000 parts. The WebKit of Playwright does not give the mouse to a page, so nothing is played there. A folder after `--` keeps the pictures, and `--browsers` picks browsers: `npm run e2e:editor -- shots --browsers firefox`.
