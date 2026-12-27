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

1. **Surfaces.** It reads floors, ramps, ladders, water and zones from the solids.
2. **Stages.** For each stage it starts where a fall goes back to. It keeps many moments of a player and tries whole moves from them: a run-up and a jump with some strafes, a ride along a ramp, a climb, a swim. Moves that work or come close are changed a little and tried again. Places where nobody has been get more turns.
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

Read `easy` like "proven" and the other two like "not found":

- The share is about the easiest way that was found. More search can only find an easier one.
- That way can be a skip. A level that is meant to be hard gets `easy` when someone can walk around the hard part.
- `medium` covers a lot. One stage of `surf-canal` got shares from 6% to 98% with five seeds. So `medium` stages are not in any order, and neither are hard ones.
- The errors are a guess at a decent player. They were not measured on people.

A map is as hard as its hardest stage. Many hard maps have easy stages in them.

## What was measured

On 28 December 2026, on a Mac with 12 cores that also did other work. Node 26, 64 ticks, 6 threads, patience 180 (60 for `bhop`, `kz`, `surf` and `surf-canal`), seeds 1, 2 and 3. The command was `npm run e2e:check -- --maps all --seeds 1,2,3 --threads 6 --patience 180 --hard`, map by map. Every proof was judged once more outside of the engine.

| Map | Proven | Seconds to the proof | Hardest stage: label and share |
| --- | --- | --- | --- |
| `bhop` | 3 of 3 | 0.7, 0.8, 0.6 | easy 93%, easy 95%, easy 84% |
| `kz` | 3 of 3 | 1.1, 1.0, 1.0 | easy 92%, easy 92%, easy 97% |
| `surf` | 3 of 3 | 0.6, 0.6, 0.6 | easy 98%, easy 98%, easy 97% |
| `kz-spire` | 3 of 3 | 0.9, 1.8, 2.5 | easy 91%, easy 92%, medium 70% |
| `surf-hard` | 3 of 3 | 3.6, 4.5, 3.7 | medium 62%, medium 11%, medium 24% |
| `surf-orbit` | 3 of 3 | 4.3, 5.9, 4.5 | medium 62%, medium 10%, medium 6% |
| `surf-needle` | 3 of 3 | 4.2, 11.9, 11.9 | medium 8%, hard 0%, hard 0% |
| `surf-canal` | 3 of 3 | 16.5, 19.1, 18.0 | medium 53%, medium 43%, medium 6% |
| `kz-hard` | 3 of 3 | 15.5, 29.9, 13.7 | hard 0%, hard 0%, hard 0% |
| `kz-wells` | 3 of 3 | 36.0, 73.0, 19.2 | hard 0%, hard 0%, hard 0% |
| `bhop-beams` | 2 of 3 | 16.9, 21.0, not in 180 | hard 0%, hard 2% |
| `bhop-shards` | 2 of 3 | 171, not in 180, 37 | hard 0% (only seed 3 was measured) |

- **The labels hold for the beginner rooms.** `bhop`, `kz` and `surf` were `easy` with seeds 1 to 5. The lowest share was 84%.
- **They do not hold for hard maps.** `kz-spire` is meant to be very hard and gets `easy`: the run in `fixtures/runs` touches 6 of its 19 floors, slopes and ladders and skips the rest. `surf-canal` is meant to be moderate, and seed 4 found an easy way through all three stages. So `easy` on a map that you meant to be hard is a hint to look at the replay.
- **Along a run.** With the runs in `fixtures/runs` as the route, `bhop`, `kz` and `surf` were `easy` with 93%, 96% and 99%, and `kz-spire` was `hard` with that seed. For `surf-canal`, stage 1 got no measure, because no way along the run was found in 20 seconds. One seed each.
- **128 ticks.** `bhop`, `kz`, `surf`, `surf-hard` and `kz-hard` were proven with seeds 1, 2 and 3, in 0.6 to 19 seconds.
- **Measuring takes long.** It took 16 to 295 seconds for a beginner room, and up to 12 and a half minutes for a map with more stages.

[`fixtures/runs`](../fixtures/runs) has one of these runs for each map. A test plays them in Node, and `npm run browsers` plays them in Chromium, Firefox and WebKit. All give the same ticks and checksums.

## What it can not do

- It finds a way, not your way. Give it a run in the request (`run`) and it measures along the surfaces that this run touched. The command has no option for that yet.
- A spawn outside of the start zone is searched badly.
- It does not know tricks that its moves can not say, such as jumping off the side of a ladder onto a ramp at a chosen tick.
- `movement` settings that are far from the presets were not tried.
