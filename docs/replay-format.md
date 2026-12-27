# Replays

A replay is what a player did, tick by tick: the keys and the view. It has no positions in it. Playing it through the physics gives the positions, the time and the finish again, and that is how a run is checked.

It proves that the inputs lead to the finish by the rules, and how many ticks it took. It does not prove that a person pressed the keys.

## What makes it exact

- The view in the game is always `base + counts * unit`, in degrees. `base` is the yaw and pitch that a spawn, a stage, a gate or a teleport set, `counts` is a whole number, and `unit` is the degrees for one count of the mouse. The game plays with exactly that value. Fractions of a count that a browser reports are carried over to the next move.
- Pitch stops at the last whole count inside 89 degrees up and down.
- `unit` comes from the sensitivity when the run starts. Changing the sensitivity, the tick rate or the movement settings puts the player back on the spawn.
- The game and a replay go through the same code for a tick (`RunDriver`), in the same order: the turn, the checkpoint, the teleport, then the physics with the keys. So in the game a checkpoint or teleport waits for the next tick, and a tick takes one of them.
- Being put on the spawn leaves nothing behind of what came before. A jump key that is still held counts as pressed again.
- A map is a physics world of its own at its own origin, and is laid out without the functions that differ between browsers. See [map-format.md](map-format.md).

## When it is recorded

From the last time the player was put on the spawn to the tick of the finish. Every restart begins a new one. A fall back to a stage, a checkpoint and a teleport are part of the run. Only maps that are scored by time are recorded.

Past the limit of ticks nothing is kept, and the game says so. The clock goes on.

## What is in it

A header, as JSON. A key that is not in this list is an error:

| Key | What it is |
| --- | --- |
| `version` | `1` |
| `map` | id of the map, for people, 1 to 200 characters. The hash decides |
| `hash` | hash of the map that was played, 64 hex digits in lower case |
| `physics` | exact version of `@unsurf/cs-movement` |
| `tickRate` | 64 or 128 |
| `unit` | degrees for one count, more than 0 and at most 1 |
| `ticks` | how many ticks there are |
| `movement` | only when the player changed the movement settings, and then all five of them. Such a run can be watched, and has no place on a board |

Then three tracks, one after the other. Each covers exactly `ticks` ticks:

- **Keys.** Pairs of varints: how many ticks, and the keys held in them as bits. forward 1, back 2, left 4, right 8, jump 16, duck 32, walk 64, set checkpoint 128, teleport 256. The last two act once in every tick that has them, before its physics. In a map without checkpoints they do nothing.
- **Yaw.** For each tick one varint. 0 is no turn. Anything else is the turn in counts minus the turn of the last tick that had one, as zigzag, plus 1. Positive turns left.
- **Pitch.** The same. Positive turns up.

A varint has seven bits in each byte, lowest first, and at most four bytes. Each number has one spelling: zeros in front are an error. Zigzag makes 0, -1, 1, -2, 2 into 0, 1, 2, 3, 4.

A varint with the length of the header, the header and the tracks are one block of bytes. It is compressed with raw deflate, and the CRC-32 of the compressed bytes follows as four bytes, lowest first. The CRC finds a link that was cut off or mistyped before anything is unpacked. It is no protection against someone who means harm. All of it is written as base64url without padding where text is needed. In a file it is `{ "format": "cs-movement-course/replay", "version": 1, "data": "..." }`, and the name ends in `.replay.json`. In a link it is the part after `#run=`.

## Reading one from a stranger

- The compressed text is at most 262,144 characters, and unpacking stops with an error after 4 MB. It is fed 512 bytes at a time, so it stops within about half a megabyte of that.
- At most 230,400 ticks: 30 minutes at 128 ticks, an hour at 64. Playing that many takes about 0.2 seconds in Node.
- One turn is at most 2^24 counts, and all turns left and right together are at most 90,000,000 degrees. Up to there the sine of the physics is exact.
- Every number is checked for its range, and the tracks have to cover exactly `ticks` ticks with nothing left over. No length is trusted: memory is only used for what was really read.
- The hash and the physics version have to match before anything is played.
- The claimed time is never used. The time is what playing it gives.
- A replay has no place for a position, and what plays it only passes on keys and turns.

## The time

The official time is the clock in ticks: from the tick in which the player leaves the start, to the tick that reaches the finish, both counted. Divided by the tick rate it is the seconds the game shows, without rounding. Walking back into the start and teleporting out of it goes on with the same run, and that time counts too.

`playReplay` also gives the clock at each stage, the falls, the teleports, the tick in which the clock started, and a checksum over the position, speed and view after every tick. Two plays with the same checksum went the same way.

## How long a link gets

Measured on 27 December 2026:

| Run | Characters a minute |
| --- | --- |
| The sample map, played by a script with real mouse events in Chromium, 60 frames a second | 6,768 |
| Simulated hand, 64 ticks, 60 frames a second | 6,764 |
| Simulated hand, 128 ticks, 60 frames a second | 8,883 |
| Simulated hand, 128 ticks, 144 frames a second | 11,832 |
| Simulated hand, 128 ticks, 240 frames a second | 11,603 |

The simulated hand is a computed one, not a person: a 1000 Hz mouse that strafes without a pause, with tremor and sensor noise. Nobody has measured a person yet.

Two minutes of it are 23,206 characters at 128 ticks and 240 frames a second. A link with that, and one with 259,406 characters, opened in Chromium 160, Firefox 162 and WebKit 27.2. So the limit of the text is the limit here: about 23 minutes of that hand. Browsers are not what cuts a link off, chat apps are, some of them at 2,000 characters. A file always works.

Writing the turn as a change since the last one, with yaw and pitch apart, made these runs 17% to 25% shorter than writing the turns in pairs.
