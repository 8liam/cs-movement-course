# Building a map

`npm run dev` in your project opens the editor. A new map already has a start, something to do and a finish. Press **P** to play it, and **P** again to come back. "Keys" at the top lists every key.

## Get around

| To | Do this |
| --- | --- |
| Look | Hold the right mouse button and move |
| Fly | The same, with W A S D. E goes up, Q down, Shift faster |
| Go closer | Mouse wheel |
| See it from above, the front or the side | 2, 3 or 4. 1 goes back to 3D |
| See everything, or what is selected | F |

## Place and change parts

1. Click a part on the left, or drag it to where you want it.
2. Drag the part to move it. Dots change its size, the ring turns it.
3. For exact numbers, type them on the right. Sums work too, like `512 + 32`.

Things land on the grid. `[` and `]` make it finer or coarser, and Alt turns it off while you drag. The arrow keys move a part one step, R turns it, Ctrl D doubles it, Del removes it. On a Mac, Cmd takes the place of Ctrl.

From above you do not see how high something is. When you drop a part over nothing, the editor tells you its height, and you change it under Place, Y.

## Exact things

| For | Key |
| --- | --- |
| The next ramp, exactly where this one ends | N. Shift N bends it like the last one |
| A row, a circle or a spiral of the same part | K |
| Any shape: move the corners of a block or a wedge | C, and V for a new corner |
| How far it is from one point to another | G |

A curved surf ramp should bend around the side that nobody rides. "Bend left" and "Bend right" do that, and the editor tells you when you bend a ramp the other way.

## Zones

Click a zone on the left, then drag over the floor. It gets its height by itself.

| Zone | What it does |
| --- | --- |
| Start | The clock starts when a player leaves it |
| Finish | The clock stops |
| Stage | A fall brings the player back here, and not to the start |
| Reset | Touching it counts as a fall |

Stages are played in the order of the list on the right, and you can change that order. Select a stage and press "Play from this stage" to begin there. Falling below "Fall height" of the map counts as a fall as well.

Z starts drawing a zone, and Shift Z hides zones and names. T writes on a floor or a wall.

## Warnings and the check

The button at the top says what is odd about the map, such as a spawn inside a block. A warning never stops you.

**B** asks whether the map can be done. A bot looks for a way that a hand could do, and you can go on building meanwhile.

- **Done by the bot:** press "Watch the bot". It takes the easiest way it finds, so you also see a skip that you did not mean.
- **Not shown yet:** the map shows how far the bot got, and "Look at the place" takes you there. A person may still do it. "Search longer" tries other ways.
- **How hard is it?** The bot plays the map many times with the mistakes of a person. Easy, medium or hard is a hint, and on hard maps it is often wrong. If you finished the map yourself, it measures along your run.

## Maps and files

Every change is saved by itself into `maps/`, and Ctrl Z undoes it. Under "Maps" you make, copy, rename and delete maps. A deleted one goes to `maps/.trash/`. When you change a file in another program, the editor takes the new version, or asks when you have work of your own that is not saved.
