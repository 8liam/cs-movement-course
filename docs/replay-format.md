# Replays

A replay is what a player did, tick by tick: the keys and the view. It has no positions in it. Playing it through the physics gives the positions, the time and the finish again, and that is how a run is checked.

It proves that the inputs lead to the finish by the rules, and how many ticks it took. It does not prove that a person pressed the keys.

## What makes it exact

- The view in the game is always `base + counts * unit`, in degrees. `base` is the yaw and pitch that a spawn or teleport set, `counts` is a whole number, and `unit` is the degrees for one count of the mouse. The game plays with exactly that value. Fractions of a count that a browser reports are carried over to the next move.
- `unit` comes from the sensitivity when the run starts. Changing the sensitivity, the tick rate or the movement settings starts over.
- A map is a physics world of its own at its own origin, and is laid out without the functions that differ between browsers. See [map-format.md](map-format.md).

## When it is recorded

From the last time the player was put on the spawn to the tick of the finish. Every restart begins a new one. A fall back to a stage, a checkpoint and a teleport are part of the run.

## What is in it

A header, as JSON:

| Key | What it is |
| --- | --- |
| `version` | `1` |
| `map` | id of the map, for people. The hash decides |
| `hash` | hash of the map that was played |
| `physics` | exact version of `@unsurf/cs-movement` |
| `tickRate` | 64 or 128 |
| `unit` | degrees for one count, more than 0 and at most 1 |
| `ticks` | how many ticks there are |
| `movement` | only when the player changed the movement settings. Such a run can be watched, and has no place on a board |

Then two tracks:

- **Keys.** Pairs of varints: how many ticks, and the keys held in them as bits. forward 1, back 2, left 4, right 8, jump 16, duck 32, walk 64, set checkpoint 128, teleport 256. The last two act once, before that tick.
- **View.** For each tick the change in counts since the tick before, yaw then pitch, as zigzag varints. A still view is written as a count of still ticks.

Header length, header and tracks are one block of bytes, compressed with raw deflate, and written as base64url where text is needed. In a file it is `{ "format": "cs-movement-course/replay", "version": 1, "data": "..." }`. In a link it is the part after `#run=`.

## Reading one from a stranger

- The compressed text is at most 256 KB, and unpacking stops with an error after 4 MB.
- At most 230,400 ticks: 30 minutes at 128 ticks, an hour at 64.
- Every number is checked for its range, and the tracks have to cover exactly `ticks` ticks with nothing left over.
- The hash and the physics version have to match before anything is played.
- The claimed time is never used. The time is what playing it gives.
