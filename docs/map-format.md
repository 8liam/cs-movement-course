# Map files

A map is one JSON file in `maps/`. The name of the file without `.json` is the id of the map: lower case letters, digits and hyphens, at most 64 characters. `hub` is taken.

This page is the contract. The editor writes these files, the game, the checker and the leaderboard read them, and people may write them by hand.

## Coordinates

Units are Source units: a player is 32 wide and 72 high. Y is up. A yaw of 0 looks along -Z and 90 along -X, so a larger yaw turns left. Every coordinate is between -65536 and 65536, and so is every corner once a map is laid out. A yaw is between -3,600 and 3,600 degrees, and a pitch between -89 and 89. Only a booster may point straight up or down.

The least size of anything is 0.01. That holds as well for what a part is cut into: every step of `stairs` is at least 0.01 high and deep, every strip of wall that a `window` leaves is at least 0.01 thick, and every piece of a `ramp` is at least 0.01 long. Only the sides of a thin `column` may be shorter.

## The file

```json
{
  "version": 1,
  "title": "First steps",
  "mode": "bhop",
  "author": "someone",
  "movement": "bhop",
  "spawn": { "at": [0, 0, 0], "yaw": 0 },
  "parts": [
    { "id": "floor", "type": "block", "min": [-128, -16, -128], "max": [128, 0, 128], "surface": "start" },
    { "id": "ramp", "type": "ramp", "at": [0, 0, -400], "yaw": 0, "face": "left", "length": 1200, "fall": 0.3, "width": 256, "steepness": 1.25, "turn": -45 }
  ],
  "zones": [
    { "id": "start", "type": "start", "min": [-128, 0, -128], "max": [128, 96, 128] },
    { "id": "finish", "type": "finish", "min": [-128, -600, -2000], "max": [128, -500, -1800] }
  ],
  "signs": []
}
```

| Key | What it is |
| --- | --- |
| `version` | `1`. A newer number than the package knows is an error that says to update |
| `title` | 1 to 80 characters |
| `mode` | `bhop`, `surf` or `kz`. Where it hangs in the hub, and what the editor offers first. It changes no physics |
| `author` | Optional, at most 80 characters. Only shown |
| `movement` | A [preset](#movement). Or an object with all of `airAccelerate`, `autobhop`, `bhopSpeedClamp`, `prestrafe`, `stamina`. `airAccelerate` goes from 0 to 10,000, `prestrafe` is `off`, `free`, `kzt` or `skz`, the others are `true` or `false`. It may also have a `game`: `csgo`, which is what it is when left out, or `css` for [the player of Counter-Strike: Source](#counter-strike-source) |
| `tickRate` | Optional: 64, 66, 100 or 128. How many ticks a second this map is played with, by everybody. When left out it is 66 with the `ksf` preset and 128 with everything else. 66 is a name, as it is on servers: a tick takes 15 ms, so there are 66.67 of them in a second |
| `prespeed` | Optional. Most horizontal speed in the start zone, 1 to 3,500. The `surf` and `ksf` presets have 260 when this is left out, `null` turns it off. Without one, a run-up and one jump out of the zone keep all their speed. A hop right after a landing, and flying back into the zone, are held to 250 |
| `checkpoints` | Optional. Teleport checkpoints. On for `kz`, `kzt`, `skz` and `vnl` when left out. In a map without them the keys for them do nothing |
| `spawn` | Feet position, `yaw`, and an optional `pitch` |
| `parts` | Everything solid, moving platforms, ladders, water and boosters, in order |
| `zones` | Start, stages in the order they are played, finish, resets |
| `signs` | Text on floors and walls |
| `killY` | Optional. Feet below this have fallen. When left out: 256 under the lowest part of the map, and under the lowest place that a platform gets to |
| `fallsBelow` | Optional, for a map with stages. The same for a run that is still before its first stage. `killY` when left out |

### Movement

| Preset | Plays like | Auto bhop | Prestrafe | A hop at 300 u/s leaves with |
| --- | --- | --- | --- | --- |
| `bhop`, `surf` | A server for that mode. `surf` also limits the speed out of the start | Yes | `free`, about 256 u/s | 300 |
| `kz` | The defaults of `@unsurf/cs-movement` | Yes | `free` | 286 at most |
| `kzt` | KZTimer | Yes, KZTimer itself has none | `kzt`, about 276 with a strafe key and a turn to its side | 300, and never more than 380 |
| `skz` | SimpleKZ of GOKZ | Yes, SimpleKZ itself has none | `skz`, about 276 with any key and a turn | 260: a fifth of the landing speed, and 200 |
| `vnl` | Vanilla of GOKZ | No | `off` | 286 at most |
| `stock` | The same as `vnl`, without checkpoints | No | `off` | 286 at most |
| `ksf` | The surf servers of KSF, in Counter-Strike: Source. It limits the speed out of the start as `surf` does | Yes | `free` | 300 |

`kzt` and `skz` are more than a prestrafe: ladders climb at 200 u/s and not at 156, and the ground accelerates as on those servers. GOKZ runs at 128 ticks, and so does a map here that names no other `tickRate`. The slope fix and the faster duck of SimpleKZ are not in the physics.

### Counter-Strike: Source

`"game": "css"` and the `ksf` preset have the player of Counter-Strike: Source. It is 62 units tall and 45 ducked, where the one of CS:GO is 72 and 54. Ducking takes 0.4 seconds and standing up 0.2. There is no jump while the player stands up. Without auto bhop, a jump key that went down in that time has to be pressed again. Ground friction is 4 and acceleration 10, which is what the public Source SDK has as the defaults.

`ksf` has an `airAccelerate` of 150 and 66 ticks. Most KSF servers run at 66, and two at 100: write `"tickRate": 100` for those. KSF does not publish its settings. The 150 is what players report, and the 260 out of the start is the one of the `surf` preset. The sizes were looked up, and the heights of jumps match [Valve's table for Counter-Strike: Source](https://developer.valvesoftware.com/wiki/Dimensions_(Half-Life_2_and_Counter-Strike:_Source)). How high the eyes of a ducked player are, 47, has no source.

Unknown keys are errors, so a spelling mistake is found and nothing is dropped in silence. Everything in the three lists has an `id`, and may have a `name` of at most 80 characters for the person who edits it. An `id` follows the rule for the id of a map and is used once in the whole file: a zone may not have the `id` of a part. A key that is written twice in the same `{ }` is an error too, because JSON would drop the first without a word.

## Parts

Every part that is laid out from a few numbers says so with its `type`. `surface` is paint: `block` (the default), `floor`, `wall`, `start`, `goal` or `glass`. Ladders, water and boosters have none. Any part may have a `yaw`, in degrees. It turns a part around the middle of its box, a column around its `at`, and a ramp around the start of its ridge. Turns by 90, 180 and 270 degrees are exact for all but a column. A part that is turned a little is hit where it is drawn, even at a hundredth of a degree.

| `type` | Its numbers |
| --- | --- |
| `block` | `min`, `max` |
| `wedge` | `min`, `max`, and `rise`: the side at which it has its full height, `north` (-Z), `south`, `west` (-X) or `east`. `low` is the height at the other side, 0 when left out, or at least 0.01. It has to be less than the full height |
| `hull` | `points`: 4 to 32 corners. The solid is the convex shape around them. This is the one for exact, odd shapes. A corner inside the shape is an error, because it would vanish. The order of the corners does not matter |
| `column` | `at` (middle of its foot), `radius` (out to a corner), `height`, `sides` (3 to 32). One flat side looks along the `yaw` |
| `stairs` | `min`, `max`, `rise` as for `wedge`, `steps` (2 to 64). Every step stands on the bottom |
| `window` | `min`, `max`, `hole`: `{ "min": [across, up], "max": [across, up] }` in units from the bottom and from the end with the lowest X, or the lowest Z for a wall that is wider along Z. A wall with one hole. The hole may reach an edge, for a doorway, but not take the whole wall. An end within 0.0001 of an edge reaches it |
| `ramp` | See below |
| `ladder` | `min`, `max`. Every side can be climbed |
| `water` | `min`, `max`. The top is the surface |
| `platform` | A block that goes to and fro. See [below](#platforms) |
| `booster` | A box that makes players fast. See [below](#boosters) |

### Ramps

`at` is where the ridge begins, `yaw` the way it runs, 0 when left out. `face` is the side of the ridge that is ridden, `left` or `right`, seen along the way.

| Key | What it is |
| --- | --- |
| `length` | Along the ridge. A bend has a least length, see below |
| `fall` | How far the ridge sinks for each unit of length, at most 10. Below zero goes up |
| `fallAtEnd` | The same at the end, for a ridge that sags or arches evenly |
| `turn` | Degrees it bends to the left over its length, 0 when left out. Below zero bends right. A ramp that bends less than 0.001 degrees is straight |
| `width` | How far the face reaches out, level |
| `steepness` | How far the face falls for each unit across, at most 100. 1.02 and less can be stood on |
| `back` | How far the solid reaches behind the ridge, 40 when left out. As much as `width` gives a ramp with a face on either side |

A bend has to go around the side that nobody rides. Then the key that holds a rider on the ramp is also the key of the turn: a `left` face bends right (`turn` below zero, D and the mouse to the right), a `right` face bends left (A and the mouse to the left). The other way around is allowed and gives a warning.

A bend may not be tighter than the solid is wide. On the inside of the bend the solid reaches `back` from the ridge, or `width` when it bends toward the face. The middle of the bend has to be further away than that, or the pieces would turn inside out. So `length` is at least

```text
reach * turn * pi / 180 + 0.01 * pieces
```

with `turn` above zero, and one piece for every 2.5 degrees or for every 0.05 that the fall changes, whichever gives more. A ramp of 200 wide with a `back` of 40 that bends 180 degrees away from its face needs 126.39. A shorter one is an error that says the least length and the most turn. `leastRampLength` gives that length to an editor.

### Platforms

```json
{ "id": "ferry", "type": "platform", "min": [-64, 0, -400], "max": [64, 16, -272], "travel": [0, 0, -512], "seconds": 4, "wait": 1 }
```

`min` and `max` are the block at the beginning of its way. It goes in a straight line to the other end and comes back, over and over, at the same speed all the time.

| Key | What it is |
| --- | --- |
| `travel` | `[x, y, z]` from the beginning of its way to the end. These are directions of the map: `yaw` turns the block and not its way |
| `seconds` | How long it takes one way, 0.1 to 600 |
| `wait` | How long it stands at each end, 0 to 600 seconds, 0 when left out |
| `offset` | So many seconds of its round are over when a player spawns, 0 to 2,400, 0 when left out. Two platforms with different offsets are never in the same place of their way |

All times are rounded to whole ticks. A platform may go 3,500 units a second at most, and a map can have 100 of them.

**Where it is** depends on one thing: the ticks since the player was put on the spawn of the map. The round begins with the wait at the beginning.

- R, and every other way back to the spawn, puts all platforms back to the beginning.
- A fall in a stage does not, because the clock goes on as well. The platforms go on, and the player waits for the next one.
- A teleport to a checkpoint does not either. A checkpoint that was set on a platform belongs to that platform, so the teleport goes to the same spot on it, wherever it is by now. When a platform is in the way at a checkpoint, the teleport does nothing, and the game says so.
- A map in a hub begins when the player enters it, whatever happened in the others.
- In a replay they are where they were for whoever played it.
- A ghost rides platforms of its own, which are not drawn. It may have left the start earlier or later after its spawn than you, and then it seems to stand on nothing.

**What it does to a player:**

- It carries whoever stands on it, up, down and to the side, without a hop. On it a player walks and is slowed down as on any other ground. All speed counts from the platform.
- Leaving it adds the speed of the platform, up and down too. A jump from one that goes up is higher, a jump forward from one that goes forward is longer. Landing on it takes its speed away again. So a jump straight up lands where it began.
- It pushes a player who is in its way, and gives them no speed. A step of up to 18 units is no obstacle to that.
- A player who has no room left is crushed. That is a fall, with everything that a fall does.
- Other solids do not stop it. It goes through them, so mind where its way leads. Where ground and a platform are at the same height, the ground counts.
- It is always a box, so nobody can surf on one. A player who surfs on a ramp and meets one is pushed like any other.

### Boosters

```json
{ "id": "jump-pad", "type": "booster", "min": [-64, 0, -400], "max": [64, 16, -272], "yaw": 0, "pitch": 60, "speed": 800 }
```

A booster is not solid. A player who touches it gets at least `speed` in its direction.

| Key | What it is |
| --- | --- |
| `yaw` | Turns the box and the direction. 0 pushes along -Z, 90 along -X |
| `pitch` | How far up it pushes, -90 to 90, 0 when left out. 90 is straight up |
| `speed` | 1 to 3,500 units a second |

- It adds what is missing and no more. Going through it twice, or standing in it, never adds up. Whoever is faster in that direction already is left alone.
- It leaves the speed to the side as it is.
- It works in every tick in which the player touches it, after the physics of that tick, on the ground, in the air, on a ramp and in water. It does not matter how thin it is and how fast the player goes through. It does nothing for a player who climbs a ladder.
- To lift somebody off the ground it has to push up with more than 140, the same number that ends a surf on flat ground. A direction of 60 degrees with a speed of 800 does.
- A `prespeed` still holds in the start zone, after the booster.
- With `kz`, `kzt` and every other movement whose ground holds runners to a speed, a flat booster on the ground helps only a player who jumps in it. The editor warns about that.

A map can have 200 boosters.

## Zones

Each has `id`, `type`, `min` and `max`. A zone counts when the player's box overlaps it.

| `type` | What it does | More keys |
| --- | --- | --- |
| `start` | The clock starts on leaving it. One or more | |
| `stage` | Reaches the next stage, in the order of the file. A later stage only counts after all before it. Touching one too early is a fall | `spawn` (where a fall goes back to), `fallsBelow` (optional height at which this stage counts as fallen, `killY` when left out), `isWarp` (optional: also moves the player to the spawn) |
| `finish` | Stops the clock, when all stages were reached | |
| `reset` | Touching it is a fall | |

A map without a start or a finish can be saved and played. The clock needs both, so without one of them it never arms or starts, cannot be checked and has no board. The editor says what is missing.

## Signs

`id`, `text` (at most 200 characters, `\n` for a new line), `at`, `on` (`floor` or `wall`), and optional `yaw`, `size` (height of a letter, 1 to 1,024), `align` (`left`, `center` or `right`) and `tone` (`ink` or `paper`).

## Errors and warnings

An error stops a map from loading. It names the part by its `id` (and `name`), its place in the file, and says what is wrong and what to do in plain words. All errors are given at once. What needs a sound file to look at, like the number of solids, is told when the rest is right. Keys that are written twice are told alone, with their lines, because nobody knows which of the two was meant.

A message may end up in a terminal or in the log of a workflow, and the file may come from a stranger. So text from the file is cut, control characters in it are written like `\u001b`, and of a list or an object it only says that it is one. The same goes for `path` and `partId`: an `id` that could not be shown as it is gives no `partId`.

A warning never stops anything. There is one for each of these:

- a bend the wrong way
- a spawn, of the map or of a stage, inside a solid, in the air or under the height of a fall
- no start, or no finish
- a zone nobody can be in, because it is inside a solid, or under the height at which a player has fallen by the time it counts: a stage while the one before it is played, the finish in the last, a start or a reset at any time
- a face steeper than 1.0 and up to 1.1, measured on the solid. A ridge that falls makes the face a little steeper than its `steepness`
- parts that cover each other exactly, corner for corner
- a platform that goes nowhere, faster than 1,000 units a second, or under the height of a fall
- a platform whose way begins or ends inside a solid. What it goes through between the two is not looked at
- a platform that comes through a spawn
- a booster nobody can get into, or one on the ground that is too weak to lift anybody or helps only who jumps
- zones and spawns that were not checked. Looking for room stops after 100,000 positions in a map, and one zone may take 20,000 of them

## Limits

A file is at most 2 MB, with at most 4,000 parts, 100 platforms and 200 boosters among them, 500 zones and 1,000 signs, and a map is at most 20,000 solids when it is laid out. They keep a map from a stranger from stopping a workflow or a browser.

## Laying out

`layMap(map)` turns a file into what the game plays: convex solids, boxes for zones, and signs. The same file always gives the same numbers, in every browser and in Node. So it uses `+ - * /`, `Math.sqrt`, and `sin` and `cos` of `@unsurf/cs-movement`, and none of `Math.sin`, `Math.cos`, `Math.tan`, `Math.atan2`, `Math.hypot`, `Math.pow`, `Math.exp`. Those may be used where only a picture depends on them. An order may not depend on them either, because the order of corners decides the order of the planes.

What can not be laid out in finite numbers is an error, never a map.

Every map is a world of its own around its own origin. What other maps a project has changes nothing about it: no doorway is cut into it for the way back to the hub. That is `H` and the menu.

What the file does not say comes from the rest of it:

- the edge of the map is 1,024 units beyond all parts, zones and spawns, and beyond every place that a platform gets to. Signs do not count. Leaving it to a side is a fall
- the mist begins 200 above `killY` and closes 100 below. It is only a look
- `mode` picks the wall of the hub, and the first ideas in the editor

## The hash

A replay and a board belong to one version of a map. The hash is SHA-256, in hex, over one canonical text of everything that decides a run and nothing else:

- the version of the hash itself, the version of the physics, and the version of the rules that the sandbox adds: the clock, stages, falls, checkpoints and the start
- `tickRate`, but only when it is not 128, and `game`, but only when it is not `csgo`, so that maps from before there was a choice keep their hash
- the movement settings, whether there is a clock, `prespeed`, `checkpoints`, `killY` and `fallsBelow`, with the defaults filled in. `fallsBelow` counts only in a map with stages
- the spawn, and every solid, ladder and body of water as its bounds and brush planes, in order
- only when the map has any: the version of the rules for platforms and boosters, each platform with its way and its times, and each booster with its direction and speed. So maps from before 0.6.0 keep their hash
- the zones, with the spawn, `fallsBelow` and `isWarp` of each stage
- the edge of the map, only its X and Z, because leaving it to a side is a fall and leaving it over the top is not

The version of the physics is the last version of `@unsurf/cs-movement` that changed how an older map plays: 0.9.0. A newer one that only adds something, such as 0.10.0 with Counter-Strike: Source, is not in the hash. Maps keep their boards through it. `PHYSICS_VERSION` is the one in the hash, and `LIBRARY_VERSION` the one that is installed.

Each of these is one line of words with a space between them, and numbers are written the way JavaScript does. `hashInput` gives the text.

Text, signs, names, ids, `mode` and paint are not in it, so fixing a typo keeps the board. Neither is the order of the corners of a hull, or of the start, finish and reset zones among their own kind. The order of parts and of stages does count. Moving a wall by one unit, or turning it by a hundredth of a degree, gives a new hash.

## Versions

Four numbers can change, each for a reason of its own.

| What changes | What happens to maps and boards |
| --- | --- |
| `version` of a file | Every version keeps its reader, so an old file stays readable. A package that is older than the file says to update |
| What `@unsurf/cs-movement` does in a map that could be made before | Every map gets a new hash, and so a new board. The old boards stay for the old version, if [anybody has a run on them](leaderboard.md#versions-of-a-map) |
| The rules of a run: the clock, stages, falls, checkpoints, the start | The same |
| The way the text of the hash is put together | The same |

The `ksf` preset, `game`, and 66 and 100 ticks came after 0.6.0. A package that does not know them refuses the map with an error, and `version` stayed 1.

Platforms and boosters came with 0.6.0, and `version` stayed 1, because nothing about older maps changed. An older package does not know the two types. It refuses such a map with an error at the part, like `Part "ferry": type has to be block, wedge, hull, column, stairs, window, ramp, ladder or water. It is "platform".` It never plays the map without them. Update the package to play it.

The defaults of version 1 never change: what a preset stands for, a `back` of 40, 256 under the lowest part, the edge at 1,024 and all others on this page. A file that leaves something out has to mean the same in ten years. Another default is a new version of the format, and so is any change to how a part is laid out.
