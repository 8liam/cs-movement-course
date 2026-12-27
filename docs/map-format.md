# Map files

A map is one JSON file in `maps/`. The name of the file without `.json` is the id of the map: lower case letters, digits and hyphens, at most 64 characters. `hub` is taken.

This page is the contract. The editor writes these files, the game, the checker and the leaderboard read them, and people may write them by hand.

## Coordinates

Units are Source units: a player is 32 wide and 72 high. Y is up. A yaw of 0 looks along -Z and 90 along -X, so a larger yaw turns left. Every coordinate is between -65536 and 65536, and so is every corner once a map is laid out. The least size of anything is 0.01.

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
| `movement` | A preset: `bhop`, `surf`, `kz`, `kzt` or `stock`. Or an object with all of `airAccelerate`, `autobhop`, `bhopSpeedClamp`, `prestrafe`, `stamina`. `airAccelerate` goes from 0 to 10,000, `prestrafe` is `off`, `free` or `kzt`, the others are `true` or `false` |
| `prespeed` | Optional. Most horizontal speed in the start zone, 1 to 3,500. The `surf` preset has 260 when this is left out, `null` turns it off |
| `checkpoints` | Optional. Teleport checkpoints. On for `kz` and `kzt` when left out |
| `spawn` | Feet position, `yaw`, and an optional `pitch` |
| `parts` | Everything solid, plus ladders and water, in order |
| `zones` | Start, stages in the order they are played, finish, resets |
| `signs` | Text on floors and walls |
| `killY` | Optional. Feet below this have fallen. When left out: 256 under the lowest part of the map |
| `fallsBelow` | Optional, for a map with stages. The same for a run that is still before its first stage. `killY` when left out |

Unknown keys are errors, so a spelling mistake is found and nothing is dropped in silence. Everything in the three lists has an `id`, and may have a `name` of at most 80 characters for the person who edits it. An `id` follows the rule for the id of a map and is used once in the whole file: a zone may not have the `id` of a part.

## Parts

Every part that is laid out from a few numbers says so with its `type`. `surface` is paint: `block` (the default), `floor`, `wall`, `start`, `goal` or `glass`. Ladders and water have none. Any part may have a `yaw`, in degrees. It turns a part around the middle of its box, a column around its `at`, and a ramp around the start of its ridge. Quarter turns are exact.

| `type` | Its numbers |
| --- | --- |
| `block` | `min`, `max` |
| `wedge` | `min`, `max`, and `rise`: the side at which it has its full height, `north` (-Z), `south`, `west` (-X) or `east`. `low` is the height at the other side, 0 when left out. It has to be less than the full height |
| `hull` | `points`: 4 to 32 corners. The solid is the convex shape around them. This is the one for exact, odd shapes. A corner inside the shape is an error, because it would vanish |
| `column` | `at` (middle of its foot), `radius` (out to a corner), `height`, `sides` (3 to 32). One flat side looks along the `yaw` |
| `stairs` | `min`, `max`, `rise` as for `wedge`, `steps` (2 to 64). Every step stands on the bottom |
| `window` | `min`, `max`, `hole`: `{ "min": [across, up], "max": [across, up] }` in units from the bottom and from the end with the lowest X, or the lowest Z for a wall that is wider along Z. A wall with one hole. The hole may reach an edge, for a doorway, but not take the whole wall |
| `ramp` | See below |
| `ladder` | `min`, `max`. Every side can be climbed |
| `water` | `min`, `max`. The top is the surface |

### Ramps

`at` is where the ridge begins, `yaw` the way it runs, 0 when left out. `face` is the side of the ridge that is ridden, `left` or `right`, seen along the way.

| Key | What it is |
| --- | --- |
| `length` | Along the ridge |
| `fall` | How far the ridge sinks for each unit of length, at most 10. Below zero goes up |
| `fallAtEnd` | The same at the end, for a ridge that sags or arches evenly |
| `turn` | Degrees it bends to the left over its length, 0 when left out. Below zero bends right |
| `width` | How far the face reaches out, level |
| `steepness` | How far the face falls for each unit across, at most 100. 1.02 and less can be stood on |
| `back` | How far the solid reaches behind the ridge, 40 when left out. As much as `width` gives a ramp with a face on either side |

A bend has to go around the side that nobody rides. Then the key that holds a rider on the ramp is also the key of the turn: a `left` face bends right (`turn` below zero, D and the mouse to the right), a `right` face bends left (A and the mouse to the left). The other way around is allowed and gives a warning.

## Zones

Each has `id`, `type`, `min` and `max`. A zone counts when the player's box overlaps it.

| `type` | What it does | More keys |
| --- | --- | --- |
| `start` | The clock starts on leaving it. One or more | |
| `stage` | Reaches the next stage, in the order of the file. A later stage only counts after all before it. Touching one too early is a fall | `spawn` (where a fall goes back to), `fallsBelow` (optional height at which this stage counts as fallen, `killY` when left out), `isWarp` (optional: also moves the player to the spawn) |
| `finish` | Stops the clock, when all stages were reached | |
| `reset` | Touching it is a fall | |

A map without a start or a finish can be saved and played. The clock needs both, so without one of them it has no clock, cannot be checked and has no board. The editor says what is missing.

## Signs

`id`, `text` (at most 200 characters, `\n` for a new line), `at`, `on` (`floor` or `wall`), and optional `yaw`, `size` (height of a letter, 1 to 1,024), `align` (`left`, `center` or `right`) and `tone` (`ink` or `paper`).

## Errors and warnings

An error stops a map from loading. It names the part by its `id` (and `name`), its place in the file, and says what is wrong and what to do in plain words. All errors are given at once. What needs a sound file to look at, like the number of solids, is told when the rest is right.

A warning never stops anything. There is one for each of these:

- a bend the wrong way
- a spawn, of the map or of a stage, inside a solid, in the air or under the height of a fall
- no start, or no finish
- a zone nobody can be in, because it is inside a solid or under `killY`
- a face steeper than 1.0 and up to 1.1, measured on the solid. A ridge that falls makes the face a little steeper than its `steepness`
- parts that cover each other exactly

## Limits

A file is at most 2 MB, with at most 4,000 parts, 500 zones and 1,000 signs, and a map is at most 20,000 solids when it is laid out. They keep a map from a stranger from stopping a workflow or a browser.

## Laying out

`layMap(map)` turns a file into what the game plays: convex solids, boxes for zones, and signs. The same file always gives the same numbers, in every browser and in Node. So it uses `+ - * /`, `Math.sqrt`, and `sin` and `cos` of `@unsurf/cs-movement`, and none of `Math.sin`, `Math.cos`, `Math.tan`, `Math.atan2`, `Math.hypot`, `Math.pow`, `Math.exp`. (Those may be used where only an order or a picture depends on them.)

Every map is a world of its own around its own origin. What other maps a project has changes nothing about it: no doorway is cut into it for the way back to the hub. That is `H` and the menu.

What the file does not say comes from the rest of it:

- the edge of the map is 1,024 units beyond all parts, zones and spawns. Signs do not count. Leaving it to a side is a fall
- the mist begins 200 above `killY` and closes 100 below. It is only a look
- `mode` picks the wall of the hub, and the first ideas in the editor

## The hash

A replay and a board belong to one version of a map. The hash is SHA-256, in hex, over one canonical text of everything that decides a run and nothing else:

- the version of the hash itself, the exact version of `@unsurf/cs-movement`, and the version of the rules that the sandbox adds: the clock, stages, falls, checkpoints and the start
- the movement settings, whether there is a clock, `prespeed`, `checkpoints`, `killY` and `fallsBelow`, with the defaults filled in
- the spawn, and every solid, ladder and body of water as its bounds and brush planes, in order
- the zones, with the spawn, `fallsBelow` and `isWarp` of each stage
- the edge of the map, only its X and Z, because leaving it to a side is a fall and leaving it over the top is not

Each of these is one line of words with a space between them, and numbers are written the way JavaScript does. `hashInput` gives the text.

Text, signs, names, ids, `mode` and paint are not in it, so fixing a typo keeps the board. Moving a wall by one unit does not.
