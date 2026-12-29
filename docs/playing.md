# Playing

What the numbers on the screen mean. The keys are in the menu, under "Settings and keys".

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

It shows the sync of the last jump that landed, like `84% sync`: the share of ticks in the air that ended faster than they began. A tick in the air is one that begins in the air. The one that jumps is not counted, the one that lands is. Speed is always over the ground, without the height.

After a bad jump there is one hint over it. After a good one there is none.

### Sync on the servers

[GOKZ](https://github.com/KZGlobalTeam/gokz/blob/master/addons/sourcemod/scripting/gokz-jumpstats/jump_tracking.sp) and [KZTimer](https://github.com/klyve/KZTimerGlobal/blob/master/scripting/kztimerGlobal/misc.sp) count it as here. In [shavit's bhop timer](https://github.com/shavitush/bhoptimer/blob/master/addons/sourcemod/scripting/shavit-core.sp) it is another number: the share of ticks with a turn in which the key fits the turn, whether or not speed came of it. Looked up in their code on 29 December 2026.

### Hints

A hint stays for four seconds. For every tick the game works out the most speed that the air acceleration allowed, from the speed at that moment, the settings of the map and the best view there is for it. What was missed is put down to one thing:

| Hint | What cost the speed |
| --- | --- |
| Turn faster | The view is behind the way you fly |
| Turn more slowly | The view is too far ahead of it |
| You pressed A but turned right | The turn goes against the key. The same with D and left |
| Let go of W in the air | The same tick without W would have gained more. The same with S |
| You held A and D together | They cancel each other out |
| Hold A or D and turn the same way | No key to the side |

The hint is about the one that cost the most. A wrong key has to cost a quarter of the possible speed before it is said. Turning too fast or too slowly, or no key to the side, has to cost half. A jump of less than 0.3 seconds gets none. A tick in which a wall or a speed limit had a hand is left out.

### Ramps, ladders and water

There the trainer does not count, and shows the last jump. Speed on a ramp comes from the ramp, and a strafe on it is something else. A jump that touches one of them is dropped, and so is a fall from an edge, as with the jump distance beside the speed. It goes on with the next jump from the ground.
