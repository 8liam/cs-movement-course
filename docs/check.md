# Can a person do it?

The check looks for a run through a map that a hand can do. It knows the map file and nothing else: no route, no hints, no list of jumps.

- In a project: `npx cs-movement-course check my-map`. The options are in [project.md](project.md#the-command).
- In the editor's page: `createBrowserChecker()` from `cs-movement-course/editor`.

## What the answers mean

| Answer | What it says | What it does not say |
| --- | --- | --- |
| Proven | A run within the limits of a hand exists. The replay is there, and the game plays it | That the run goes the way you meant. It may skip half of the level |
| Not found | Nothing was found in this time, with this seed | That no person can do it: not found does not mean impossible. Another seed or more time may find a run |
| Refused | The map has no start or no finish, or can not be played | |

A run is only given out as proven after all of this:

1. Its keys and turns were played from the spawn in a new game, recorded by the same code that records a person, and written as a replay. Nothing ever sets the position of the player in that game.
2. The replay was read back, and [`judgeRun`](replay-format.md) said yes to it. That is the judge of the leaderboard.
3. Its keys and turns were measured once more, without asking the search, and were within the limits below. It has no trip to a checkpoint.

A run that you give to the check goes through the same three steps. When it is within the limits, it is the proof.

## The limits of a hand

| What | Limit |
| --- | --- |
| A strafe key stays down | More than 50 ms |
| The view turns | Less than 600 degrees a second, to the side and up or down |
| Strafes in one flight | 7, or 9 for each second when that is more |
| Both strafe keys at once | Never |
| The mouse | Whole counts, at sensitivity 1 |

The view moves in sweeps like an arm does, and it trembles a little. The jump key goes down on the very tick of a landing, so a map without autobhop is asked for good timing. These numbers were chosen for a good player and were not measured on people. Some real players do more: they press both keys for a moment, or turn faster. So a run of a person can be refused as a proof although a person made it.

## How it works

1. **Surfaces.** It reads floors, ramps, ladders, water, boosters, platforms and zones from the map. Where a platform is depends on the tick, and it knows that.
2. **Stages.** For each stage it starts where a fall goes back to. It keeps many moments of a player and tries whole moves from them: a run-up and a jump with some strafes, a ride along a ramp, a climb, a swim, a jump into a booster, a wait for a platform. Moves that work or come close are changed a little and tried again. Places where nobody has been get more turns.
3. **Joining.** Whoever comes in from the stage before is faster and stands somewhere else, so the moves are fitted again, one after the other, from the spawn to the finish.
4. **Proof.** As above.

Stages and tries are shared out over threads. The same seed tries the same things in the same order. Which thread is first depends on the computer, so two checks with one seed can still give two runs.

The code is in [`src/check`](../src/check). It has no Node and no DOM in it, apart from one file for each kind of thread. A built site has nothing of it.

## How hard it is

With `--hard` it goes on after the proof. For each stage it looks for the easiest way that it can find. It practises each way with large errors, then plays the best one 600 times with normal errors: keys a little early or late, the view a little off, a place a little beside. The share that gets through gives the label.

| Label | Share of tries that work | What it means |
| --- | --- | --- |
| easy | 80% or more | An easy way through this stage exists |
| medium | Between the two | No easy way was found |
| hard | Less than 2% | Every way that was found almost never works |

A map with a moving platform gets no label. The tries play the same moves again with small errors, and each move has its moment. A person who is late waits for the next round of the platform, and those moves can not. So the share would say nothing, and the check says that it was not measured.

Read `easy` like "proven" and the other two like "not found":

- The share is about the easiest way that was found. More search can only find an easier one.
- That way can be a skip. A level that is meant to be hard gets `easy` when someone can walk around the hard part.
- `medium` covers a lot. One stage of `surf-canal` got shares from 6% to 98% with five seeds. So `medium` stages are not in any order, and neither are hard ones.
- The errors are a guess at a decent player. They were not measured on people.

A map is as hard as its hardest stage. Many hard maps have easy stages in them.

## What was measured

All on a Mac with 12 cores that also did other work, Node 26, 6 threads, seeds 1, 2 and 3. Every proof was judged once more outside of the engine.

The proofs are from 29 December 2026, at the usual 128 ticks, with patience 180. The command was `npm run e2e:check -- --maps all --seeds 1,2,3 --threads 6 --patience 180`.

The labels are from the day before, at 64 ticks, with the same command and `--hard` (patience 60 for `bhop`, `kz`, `surf` and `surf-canal`). **At 128 ticks nobody has measured the labels yet.** They are shown for what they say about the method, and the shares of your map can come out another way.

| Map | Proven | Seconds to the proof, 128 ticks | Hardest stage, 64 ticks: label and share |
| --- | --- | --- | --- |
| `bhop` | 3 of 3 | 1.5, 1.9, 1.8 | easy 93%, easy 95%, easy 84% |
| `kz` | 3 of 3 | 1.6, 2.2, 2.8 | easy 92%, easy 92%, easy 97% |
| `surf` | 3 of 3 | 1.0, 0.7, 1.0 | easy 98%, easy 98%, easy 97% |
| `kz-spire` | 3 of 3 | 4.2, 2.0, 4.5 | easy 91%, easy 92%, medium 70% |
| `surf-hard` | 3 of 3 | 7.0, 9.0, 12.8 | medium 62%, medium 11%, medium 24% |
| `surf-orbit` | 3 of 3 | 5.7, 5.4, 16.6 | medium 62%, medium 10%, medium 6% |
| `surf-needle` | 3 of 3 | 11.7, 13.2, 7.9 | medium 8%, hard 0%, hard 0% |
| `surf-canal` | 3 of 3 | 17.4, 20.1, 3.4 | medium 53%, medium 43%, medium 6% |
| `kz-hard` | 3 of 3 | 13.4, 20.9, 15.4 | hard 0%, hard 0%, hard 0% |
| `kz-wells` | 2 of 3 | 34.6, not in 180, 23.4 | hard 0%, hard 0%, hard 0% |
| `bhop-beams` | 2 of 3 | 11.8, 48.7, not in 180 | hard 0%, hard 2% |
| `bhop-shards` | 3 of 3 | 169.1, 37.1, 88.7 | hard 0% (only seed 3 was measured) |

- **64 ticks.** The day before, the same maps were proven as often, 34 of 36 times. `bhop-beams` and `bhop-shards` missed one seed each, and the beginner rooms took about half as long.
- **The labels hold for the beginner rooms.** At 64 ticks `bhop`, `kz` and `surf` were `easy` with seeds 1 to 5. The lowest share was 84%.
- **They do not hold for hard maps.** `kz-spire` is meant to be very hard and got `easy`: the run in `fixtures/runs` touches 4 of its 19 floors, slopes and ladders and skips the rest. `surf-canal` is meant to be moderate, and seed 4 found an easy way through all three stages. So `easy` on a map that you meant to be hard is a hint to look at the replay.
- **Along a run.** With a run as the route, at 64 ticks, `bhop`, `kz` and `surf` were `easy` with 93%, 96% and 99%, and `kz-spire` was `hard` with that seed. For `surf-canal`, stage 1 got no measure, because no way along the run was found in 20 seconds. One seed each.
- **Measuring takes long.** At 64 ticks it took 16 to 295 seconds for a beginner room, and up to 12 and a half minutes for a map with more stages. At 128 ticks there is twice as much to play.

[`fixtures/runs`](../fixtures/runs) has one of these runs for each map. A test plays them in Node, and `npm run browsers` plays them in Chromium, Firefox and WebKit. All give the same ticks and checksums.

## What it can not do

- It finds a way, not your way. Give it a run in the request (`run`) and it measures along the surfaces that this run touched. The command has no option for that yet.
- A spawn outside of the start zone is searched badly.
- It does not know tricks that its moves can not say, such as jumping off the side of a ladder onto a ramp at a chosen tick.
- **Moving platforms: it is weak where the moment counts.** It aims at where a platform will be, rides it, waits on it and jumps off. It proved `bhop-lifts`, which has a booster and two platforms, with each of the seeds 1 to 5, in 4 to 38 seconds at 2 to 4 threads. Nothing harder was tried. Three or more platforms that have to be taken at one moment are likely to end in "not found", and so is a map with several stages and long rounds: the stages are searched apart, and a run arrives at the next one at another moment of the round. Before it aims at a platform it does not look whether there is room on it all along the way. What it does prove is a run like any other: it was played in the game, with the platforms, and judged.
- It uses boosters as a way to get somewhere. Nobody measured how well it does with many of them in a row.
- `movement` settings that are far from the presets were not tried.
