# Map files

A map is one JSON file in `maps/`. The name of the file without `.json` is the id of the map: lower case letters, digits and hyphens, at most 64 characters.

This page is the contract. The editor writes these files, the game, the checker and the leaderboard read them, and people may write them by hand.

## Coordinates

Units are Source units: a player is 32 wide and 72 high. Y is up. A yaw of 0 looks along -Z and 90 along -X, so a larger yaw turns left. Every number is finite and between -65536 and 65536.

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
| `movement` | A preset: `bhop`, `surf`, `kz`, `kzt` or `stock`. Or an object with all of `airAccelerate`, `autobhop`, `bhopSpeedClamp`, `prestrafe`, `stamina` |
| `prespeed` | Optional. Most horizontal speed in the start zone. The `surf` preset has 260 when this is left out, `null` turns it off |
| `checkpoints` | Optional. Teleport checkpoints. On for `kz` and `kzt` when left out |
| `spawn` | Feet position, `yaw`, and an optional `pitch` |
| `parts` | Everything solid, plus ladders and water, in order |
| `zones` | Start, stages in the order they are played, finish, resets |
| `signs` | Text on floors and walls |
| `killY` | Optional. Feet below this have fallen. When left out: 256 under the lowest part of the map |

Unknown keys are errors, so a spelling mistake is found and nothing is dropped in silence. Everything in the three lists has an `id` that is unique in the file, and may have a `name` for the person who edits it.

## Parts

Every part that is laid out from a few numbers says so with its `type`. `surface` is paint: `block` (the default), `floor`, `wall`, `start`, `goal` or `glass`. Any part except `ramp` may have a `yaw`, in degrees, which turns it around the middle of its box.

| `type` | Its numbers |
| --- | --- |
| `block` | `min`, `max` |
| `wedge` | `min`, `max`, and `rise`: the side at which it has its full height, `north` (-Z), `south`, `west` (-X) or `east`. `low` is the height at the other side, 0 when left out |
| `hull` | `points`: 4 to 32 corners. The solid is the convex shape around them. This is the one for exact, odd shapes. A corner inside the shape is an error, because it would vanish |
| `column` | `at` (middle of its foot), `radius`, `height`, `sides` (3 to 32) |
| `stairs` | `min`, `max`, `rise` as for `wedge`, `steps` (2 to 64) |
| `window` | `min`, `max`, `hole`: `{ "min": [across, up], "max": [across, up] }` measured from the lower left corner of its wide side. A wall with one hole |
| `ramp` | See below |
| `ladder` | `min`, `max`. Every side can be climbed |
| `water` | `min`, `max`. The top is the surface |

### Ramps

`at` is where the ridge begins, `yaw` the way it runs. `face` is the side of the ridge that is ridden, `left` or `right`, seen along the way.

| Key | What it is |
| --- | --- |
| `length` | Along the ridge |
| `fall` | How far the ridge sinks for each unit of length. Below zero goes up |
| `fallAtEnd` | The same at the end, for a ridge that sags or arches evenly |
| `turn` | Degrees it bends to the left over its length. Below zero bends right |
| `width` | How far the face reaches out, level |
| `steepness` | How far the face falls for each unit across. 1.02 and less can be stood on |
| `back` | How far the solid reaches behind the ridge, 40 when left out. As much as `width` gives a ramp with a face on either side |

A bend has to go around the side that nobody rides. Then the key that holds a rider on the ramp is also the key of the turn: a `left` face bends right (`turn` below zero, D and the mouse to the right), a `right` face bends left (A and the mouse to the left). The other way around is allowed and gives a warning.

## Zones

Each has `id`, `type`, `min` and `max`. A zone counts when the player's box overlaps it.

| `type` | What it does | More keys |
| --- | --- | --- |
| `start` | The clock starts on leaving it. Exactly one or more | |
| `stage` | Reaches the next stage, in the order of the file. A later stage only counts after all before it. Touching one too early is a fall | `spawn` (where a fall goes back to), `fallsBelow` (optional height at which this stage counts as fallen), `isWarp` (optional: also moves the player to the spawn) |
| `finish` | Stops the clock, when all stages were reached | |
| `reset` | Touching it is a fall | |

A map without a start or a finish can be saved and played. It has no clock, cannot be checked and has no board. The editor says what is missing.

## Signs

`id`, `text` (at most 200 characters, `\n` for a new line), `at`, `on` (`floor` or `wall`), and optional `yaw`, `size`, `align`, `tone`.

## Errors and warnings

An error stops a map from loading. It names the part by its `id` (and `name`), its place in the file, and says what is wrong and what to do in plain words. All errors are given at once.

A warning never stops anything: a bend the wrong way, a spawn inside a solid or in the air, no finish, a zone nobody can be in, a face between steepness 1.0 and 1.1, parts that cover each other exactly.

## Limits

A file is at most 2 MB, with at most 4,000 parts, 500 zones and 1,000 signs, and a map is at most 20,000 solids when it is laid out. They keep a map from a stranger from stopping a workflow or a browser.

## Laying out

`layMap(map)` turns a file into what the game plays: convex solids, boxes for zones, and signs. The same file always gives the same numbers, in every browser and in Node. So it uses `+ - * /`, `Math.sqrt`, and `sin` and `cos` of `@unsurf/cs-movement`, and none of `Math.sin`, `Math.cos`, `Math.tan`, `Math.atan2`, `Math.hypot`, `Math.pow`, `Math.exp`. (Those may be used where only an order or a picture depends on them.)

Every map is a world of its own around its own origin. What other maps a project has changes nothing about it.

## The hash

A replay and a board belong to one version of a map. The hash is SHA-256, in hex, over one canonical text of everything that decides a run and nothing else:

- the version of the hash itself and the exact version of `@unsurf/cs-movement`
- the movement settings, `prespeed`, `checkpoints` and `killY`, with the defaults filled in
- the spawn, and every solid, ladder and body of water as its brush planes and bounds, in order
- the zones with their stage spawns, and the edge of the map (1,024 units beyond everything in it), because leaving it is a fall

Text and paint are not in it, so fixing a typo keeps the board. Moving a wall by one unit does not.
