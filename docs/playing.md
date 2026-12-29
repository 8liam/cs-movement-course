# Playing

What the numbers on the screen mean. The keys are in the menu, under Settings.

## The time at a stage

On reaching a stage the game says the time on the clock, and how far ahead or behind that is:

```text
STAGE 3  12.41 s  -0.32
against your best run
```

A minus is ahead and green, a plus is behind and red. The line under it says which run that is. It is the first of these that there is:

1. The run you race, from the leaderboard.
2. Your own best run in this browser. In a map with checkpoints it is the one of the same list: Pro as long as you have not used a teleport, TP after that.
3. The record of that list on the leaderboard. The board has only its time, so the game gets the run and plays it out of sight to learn its stages. Until that is done, a stage has no difference. It happens once, about 2 milliseconds in each frame, and only for a map with stages.

Without any of them there is only the time. The same goes for a run with other movement settings than those of the map, and while you watch a run.

A finish that is no best run says the same. After a best run the card says how much faster it was, and how far from the one you race.

Times on the screen are rounded up to a hundredth, and the difference is between those numbers. Where they are the same and the runs are not, it is in ticks. At 128 ticks one is less than a hundredth of a second.

A map without stages compares only the finish.

## The table of stages

In a map with stages there is a table under the clock after a finish, until you press R.

| Column | What it is |
| --- | --- |
| To | Where this part of the map ends: at a stage, or at the finish. The first part begins at the start |
| Time | From the stage before to this one |
| +/- | The same part in the run you are compared with |
| Best | Your best time ever for this part. `new` says that it is from this run |

The last row has the whole run. Under "Best" it has all your best parts together: the time you would have if they were all in one run. The clock counts ticks, so the rounded parts can add up to a hundredth or two more than the whole.

A part counts for "Best" when you reach its end, also in a run that you do not finish. Pro and TP have their own. The browser keeps them with your best times, by the hash of the map, so a changed map starts over. A map with more than 12 parts shows the 12 that made the most of a difference.

## The strafe trainer

It is off until you press G, or switch it on in the settings. The browser remembers that. It works while you watch a run too, so you can study a record. It only looks at the player: a run is the same with it and without it.

The bars are for the jump that goes on, one for each strafe, with its key under it. A bar is as high as the part of the possible speed that you gained, and orange under 40%. The numbers are of the last jump that landed. With one hop after the other there is no time on the ground to read them.

### What the numbers mean

A tick in the air is one that begins in the air. The one that jumps is not counted, the one that lands is. Speed is always over the ground, without the height.

| Number | What it is |
| --- | --- |
| Strafes | One begins when the view turns while A or D is down, and it is not the key of the strafe before. With both keys down, or none, the last strafe goes on |
| Sync | The share of ticks in the air that ended faster than they began |
| Gain | The speed you gained less the speed you lost, as a share of what the air acceleration allowed. Never under 0% |
| `+54 -4` | All speed gained in the air, and all speed lost |
| Pre | The speed you jump with. For a hop, which is a jump within a quarter of a second after a landing, it is the speed before the tick that jumps |
| Takeoff | For a hop, the speed after that tick. It is lower where the map has a takeoff clamp |

What the air acceleration allows is worked out for every tick, from the speed at that moment, the settings of the map, and the best view there is for it. So 100% is a perfect hand, and nobody has it. A tick in which a wall or a speed limit had a hand is left out of the gain. It still counts for the sync and for the speed lost.

### Where this differs from the servers

Looked up in their code on 29 December 2026.

| | Strafes | Sync |
| --- | --- | --- |
| [GOKZ](https://github.com/KZGlobalTeam/gokz/blob/master/addons/sourcemod/scripting/gokz-jumpstats/jump_tracking.sp) | Counts every change of the way the view turns, whatever the keys do. A hand that trembles counts more | The same as here |
| [KZTimer](https://github.com/klyve/KZTimerGlobal/blob/master/scripting/kztimerGlobal/misc.sp) | As here, but W counts like A and S like D, and there is no new strafe while W is held with D | The same as here |
| [shavit's bhop timer](https://github.com/shavitush/bhoptimer/blob/master/addons/sourcemod/scripting/shavit-core.sp) | Counts every press of A or D in the air | The share of ticks with a turn in which the key fits the turn, whether or not speed came of it |

W and S alone are no strafes here, so a sideways jump can show none. Its sync and gain are right. The gain in SSJ plugins such as [SlidyTimer's](https://github.com/SlidyBat/SlidyTimer/blob/master/addons/sourcemod/scripting/timer-ssj.sp) is another number: how well the view points in each tick, on average, and not how much speed came of it.

### Hints

After a landing there is at most one hint, for four seconds. For every tick the game knows how much speed was missed, and puts that down to one thing:

| Hint | What cost the speed |
| --- | --- |
| Turn faster | The view is behind the way you fly |
| Turn more slowly | The view is too far ahead of it |
| You pressed A but turned right | The turn goes against the key. The same with D and left |
| Let go of W in the air | The same tick without W would have gained more. The same with S |
| You held A and D together | They cancel each other out |
| Hold A or D and turn the same way | No key to the side |

The hint is about the one that cost the most. A wrong key has to cost a quarter of the possible speed before it is said. Turning too fast or too slowly, or no key to the side, has to cost half. A jump of less than 0.3 seconds gets none.

### Ramps, ladders and water

There the trainer says that it does not count. Speed on a ramp comes from the ramp, and a strafe on it is something else. A jump that touches one of them is dropped, and so is a fall from an edge, as with the jump distance beside the speed. It goes on with the next jump from the ground.
