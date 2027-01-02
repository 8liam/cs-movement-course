# Replays

A replay is what a player did, tick by tick: the keys and the view. It has no positions in it. Playing it through the physics gives the positions, the time and the finish again, and that is how a run is checked.

It proves that the inputs lead to the finish by the rules, and how many ticks it took. It does not prove that a person pressed the keys.

## What makes it exact

- The view in the game is always `base + counts * unit`, in degrees. `base` is the yaw and pitch that a spawn, a stage, a gate or a teleport set, `counts` is a whole number, and `unit` is the degrees for one count of the mouse. The game plays with exactly that value. Fractions of a count that a browser reports are carried over to the next move.
- Pitch stops at the last whole count inside 89 degrees up and down.
- `unit` comes from the sensitivity when the run starts. Changing the sensitivity or the movement settings puts the player back on the spawn.
- The game and a replay go through the same code for a tick (`RunDriver`), in the same order: the turn, the checkpoint, the teleport, then the physics with the keys. So in the game a checkpoint or teleport waits for the next tick, and each tick takes one command. Two presses take two ticks, in their order.
- Being put on the spawn leaves nothing behind of what came before. A jump key that is still held counts as pressed again.
- Moving platforms have no line in a replay. Where they are follows from the ticks since the player was put on the spawn, and from nothing else, and a recording begins there. How they and the boosters move a player has a number too, `MOVERS_VERSION` in `src/lib/movers/movers.config.ts`. It is in the hash of the maps that have any.
- The rules that the sandbox adds to the physics have a number, `RULES_VERSION` in `src/lib/sandbox/sandbox.config.ts`: the clock, stages, gates, falls, checkpoints and the start rules. It goes up when the same keys would give another result, and it is part of the hash of a map. So a change of the rules gives every map a new hash, and old replays and boards stay with the old one.
- A map is a physics world of its own at its own origin, and is laid out without the functions that differ between browsers. See [map-format.md](map-format.md).

## When it is recorded

From the last time the player was put on the spawn to the tick of the finish. Every restart begins a new one. After a finish the start does not start the clock again until the player was on the spawn (R, a reset or the menu), so every time that counts has a replay. A fall back to a stage, a checkpoint and a teleport are part of the run. Only maps that are scored by time are recorded.

Past the limit of ticks nothing is kept, and the game says so. The clock goes on, but such a run is no score and no best. The same goes for a page that can not make the hash of a map: browsers only do that on https and localhost.

## What is in it

A header, as JSON. A key that is not in this list is an error:

| Key | What it is |
| --- | --- |
| `version` | `1` |
| `map` | id of the map, for people, 1 to 200 characters. The hash decides |
| `hash` | hash of the map that was played, 64 hex digits in lower case |
| `physics` | version of the physics, as it is in [the hash](map-format.md#the-hash) |
| `tickRate` | 64, 66, 100 or 128, as the map has it |
| `unit` | degrees for one count, more than 0 and at most 1 |
| `ticks` | how many ticks there are |
| `movement` | only when the player changed the movement settings, and then all five of them, and `game` when it is `css`. Such a run can be watched, and has no place on a board |

Then three tracks, one after the other. Each covers exactly `ticks` ticks:

- **Keys.** Pairs of varints: how many ticks, and the keys held in them as bits. forward 1, back 2, left 4, right 8, jump 16, duck 32, walk 64, set checkpoint 128, teleport 256. The last two act once in every tick that has them, before its physics. The game writes at most one of them in a tick, and none in a map without checkpoints. There they do nothing when a replay is watched, and `judgeRun` refuses it.
- **Yaw.** For each tick one varint. 0 is no turn. Anything else is the turn in counts minus the turn of the last tick that had one, as zigzag, plus 1. Positive turns left.
- **Pitch.** The same. Positive turns up.

A varint has seven bits in each byte, lowest first, and at most four bytes. Each number has one spelling: zeros in front are an error. Zigzag makes 0, -1, 1, -2, 2 into 0, 1, 2, 3, 4.

A varint with the length of the header, the header and the tracks are one block of bytes. It is compressed with raw deflate, and the CRC-32 of the compressed bytes follows as four bytes, lowest first. The CRC finds a link that was cut off or mistyped before anything is unpacked. It is no protection against someone who means harm. All of it is written as base64url without padding where text is needed. In a file it is `{ "format": "cs-movement-course/replay", "version": 1, "data": "..." }`, and the name ends in `.replay.json`. In a link it is the part after `#run=`.

A JSON object should not have the same key twice. If the header or the file does, the last one counts, as in `JSON.parse`, and nothing says so. Use the header that `decodeReplay` gives and never search the text for a value.

## Changing the format

Any new key, bit or track needs a new `version`. A reader looks at the version first and picks the decoder that belongs to it. A decoder never guesses: what it does not know is an error. A version that is newer than the reader is an error that says to update. 66 and 100 ticks and `game` were added without one: no older replay reads in another way. A package from before them calls such a replay damaged, and not too new. That is seen where somebody picks the KSF settings on an older map and shares the run with a site that was not updated. The file around a replay has a `version` of its own, with the same rule.

## Reading one from a stranger

- The compressed text is at most 262,144 characters, and unpacking stops with an error after 4 MB. It is fed 512 bytes at a time, so it stops within about half a megabyte of that.
- At most 230,400 ticks: 30 minutes at 128 ticks, an hour at 64. Playing that many takes about 0.2 seconds in Node.
- One turn is at most 2^24 counts, and all turns left and right together are at most 90,000,000 degrees. Up to there the sine of the physics is exact.
- Every number is checked for its range, and the tracks have to cover exactly `ticks` ticks with nothing left over. No length is trusted: memory is only used for what was really read.
- The same run can be written as different text. Packing is not the same everywhere, and Node 22 ignores bytes after the packed ones where newer versions refuse them. So two runs are the same when their ticks are the same, not when their text is.
- The hash and the physics version have to match before anything is played.
- The claimed time is never used. The time is what playing it gives.
- A replay has no place for a position, and what plays it only passes on keys and turns.

## The time

The official time is the clock in ticks. It is continuous: the tick in which the player leaves the start counts, the tick that reaches the finish counts, and every tick between them counts exactly once. A tick with a fall, a gate, a teleport, a reset zone or a new stage is a tick like any other.

- Walking back into the start ends the run. With a checkpoint from that run the player can teleport out and goes on with it: stage, falls, splits and teleports are as they were, and the ticks in the start are on the clock.
- A stage or a finish that is touched in the tick that leaves the start counts.
- The speed limits of the start hold for the tick that leaves it too. Speed gained in the air after that tick is the player's.
- The clock at a stage has the tick in it that reached the stage.

Seconds are ticks divided by the tick rate, which a computer does exactly for 64 and 128. At 66 a tick is 15 ms. At 66 and 100 the result can be off by far less than a tick, and the two digits are still the right ones. The game shows two digits and always rounds up, so no run looks faster than it was. Compare ticks and not the digits.

`playReplay` also gives the clock at each stage, the falls, the teleports, the tick in which the clock started, and a checksum over the position, speed and view after every tick. The checksum is for finding differences, such as a browser that plays a run in another way. It has 32 bits and anyone can compute it, so it proves nothing.

## Boards

`judgeRun(room, replay, { hash })` decides whether a run may stand on a board. `hash` is the hash of `room`, which the board makes itself. It never comes from the replay. `playReplay` is for watching, and lets more through.

The answer is `{ ok: true, ticks, tickRate, teleports, falls, stages, checksum }`, or `{ ok: false, reason, message }`:

| `reason` | What is wrong |
| --- | --- |
| `broken` | `decodeReplay` would not have given this replay |
| `other-map` | Another hash |
| `other-physics` | Another version of the physics |
| `own-movement` | It has a `movement`, even if it is the one of the map |
| `other-ticks` | Another tick rate than the one of the map |
| `sensitivity` | A `unit` that the sensitivity setting can not make: under 0.0022 or over 0.176 |
| `no-clock` | The map has no start or no finish, or is not scored by time |
| `no-checkpoints` | A checkpoint or teleport in a map that has none |
| `two-commands` | A checkpoint and a teleport in the same tick |
| `no-finish` | The keys do not lead to the finish |
| `left-over` | There are ticks after the finish |

There is no limit on how fast the view turns. Fast flicks are legal.

The physics goes differently at each tick rate, and ticks of one are not ticks of the other. So [the map decides](map-format.md), and all its runs can be compared. Before 0.5.0 players chose the rate. Such a run at another rate than the map has can still be watched, but it gets no place on a board, and the game drops it as a best run. A best time from before 0.5.0 that no kept run stands for goes too, because nobody can tell its rate.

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
