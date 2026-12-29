# Building a map

`npm run dev` in your project opens the editor. A new map already has a start, something to do and a finish. Press **P** to play it, and **P** again to come back. "Help" at the bottom lists every key.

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

## Moving platforms

A platform goes to the end of its way and back, all the time. Its way is a line with dashes. Drag the dot at the end of it to where the platform should go. On the right you set how many seconds that takes, and how long it waits at each end. "Is ahead by" lets it begin somewhere else on its round, so that two platforms do not go together.

**O** lets all platforms move, and O again puts them back. When a platform is selected, a slider on the right shows them at any moment.

- Players are carried, and a jump takes the speed of the platform along.
- A platform pushes players out of its way. Whoever has no room left is crushed, and that is a fall.
- After a fall in a stage, and after a teleport, the platforms go on. Only R begins them again.
- Blocks do not stop a platform. The editor warns when its way ends inside one.

## Boosters

Touching a booster makes a player fast in the direction of its arrows. Turn it like any part, and drag the dot with the arrow to aim it up. Straight up it is a jump pad. "Speed" is what a player has after it. Who is faster already stays as fast, and two touches never add up.

Put one flat on the ground for a boost, on a surf ramp, or in the air to fly through. In a KZ map the ground slows runners down at once, so aim it up a little there.

## Zones

Click a zone on the left, then drag over the floor. It gets its height by itself.

| Zone | What it does |
| --- | --- |
| Start | The clock starts when a player leaves it |
| Finish | The clock stops |
| Stage | A fall brings the player back here, and not to the start |
| Reset | Touching it counts as a fall |

Stages are played in the order of the list on the right, and you can change that order. Select a stage and press "Play from this stage" to begin there. Getting under the height in "Fallen below" counts as a fall as well.

Z starts drawing a zone, and Shift Z hides zones and names. T writes on a floor or a wall.

## Warnings and the check

A button at the bottom right says what is odd about the map, such as a spawn inside a block. A warning never stops you.

"Check map" at the top, or **B**, says whether the map can be finished. Press "Let the bot try". It looks for a way that a hand could do, and you can go on building meanwhile.

- **Done by the bot:** press "Watch the bot". It takes the easiest way it finds, so you also see a skip that you did not mean.
- **No way found:** the map shows how far the bot got, and "Go to the place" takes you there. A person may still do it. "Search longer" tries other ways.
- **Moving platforms:** the bot can use them, but it is weak where the moment counts, and it can not say how hard such a map is.
- **How hard is it?** The bot plays the map many times with the mistakes of a person. Easy, medium or hard is a hint, and on hard maps it is often wrong. If you finished the map yourself, it measures along your run.

## Publish it

"Publish" at the top, or **U**, takes the map to [cs-movement-maps](https://github.com/8liam/cs-movement-maps), where it gets a page and a leaderboard. You need a GitHub account.

1. Look at the list in the dialog. A map without a start or a finish can not be sent. Everything else there is advice, and a button takes you to it.
2. Type your name on GitHub. The browser remembers it. The name of the file is the one it has here, and you can change it.
3. Press "Publish on GitHub", and do there what the dialog says. The map is in your clipboard too, for when a field on GitHub is empty.

Open the dialog again to see how the map stands: not published, published as a version, or changed since. It learns of a merge about five minutes later. A map that is there gets the button "Update on GitHub". If it plays in another way than before, it becomes a new version with an empty board. A new title or colour keeps the board.

While your pull request is open, publishing again makes a second one. To change the map in the first, edit the file in that pull request.

## Maps and files

Every change is saved by itself into `maps/`, and Ctrl Z undoes it. Under "Maps" you make, copy, rename and delete maps. A deleted one goes to `maps/.trash/`. When you change a file in another program, the editor takes the new version, or asks when you have work of your own that is not saved.
