# Plan

What this project is, what has been decided, what has been measured, and in which order to build it. Change this file when a decision changes.

## Who it is for

Anyone who wants to make a movement map: bhop, surf or KZ. They may never have written code. They can run one command in a terminal, and after that everything happens in the browser. Precise, technical maps have to be possible as well.

## Decisions

| Topic | Decision |
| --- | --- |
| Command | `npx cs-movement-course my-map` makes a project folder, like `create-next-app` does |
| First screen | The user's own map. No demo rooms. With a second map in the project, a hub with portals appears |
| Editing | Ready-made parts with handles and numbers, and plain blocks. Grid snap, exact coordinates and corner editing for precise work |
| Modes | All of them in the first version: bhop, surf with straight and curved ramps, KZ, ladders, water, duck, slides |
| Zones | Draw a box for the start, each stage, the finish and resets |
| Playtest | One key switches between editing and playing, at the place the camera is or from the start |
| Check | Can a person do it, not only a perfect machine. It shows a replay and says how hard each stage is |
| Failed check | A warning. It never blocks saving, deploying or sharing |
| Deploy | The project works on Vercel's free plan with no setup, no database and no secret |
| Leaderboard | Runs are files in a GitHub repository. A GitHub account is needed to submit, not to play |
| Physics version | The one `@unsurf/cs-movement` that this version of the package was tested with, as an exact version. [Why](project.md#versions) |
| Licence | MIT for everything here |

## How it fits together

One npm package, `cs-movement-course`, is both the command that makes a project and the thing the project depends on. A project holds only what belongs to its owner: `maps/*.json`, a small config and `package.json`. The page comes from the package too, unless the owner writes an `index.html`. The game, editor and checker stay in the package, so a fix reaches a project with an update.

### Map file

- JSON with a `version`, checked with zod wherever it is read. An error names the part and says what is wrong in plain words.
- Holds settings, spawn, solids, ladders, water, zones, stages and signs. Parts such as a curved ramp are stored as their few numbers and laid out by the package.
- Laying out must not use `Math.sin`, `Math.cos`, `Math.hypot` or others that differ between browsers. Use `sin` and `cos` from `@unsurf/cs-movement`.
- A map has a hash over its laid out geometry, settings and the physics version. Replays and boards belong to that hash.

### Saving

The editor runs only in development. It saves through the development server into `maps/`. That endpoint writes files on someone's computer, so it answers only this computer and its own page, accepts only valid maps, and can not leave the maps folder. A build has no editor endpoint in it. [project.md](project.md#saving) has the rules.

### Replays

- One entry for each tick: the keys, and the view as whole mouse counts. The game itself plays with those rounded angles, so what is stored is exactly what happened.
- It also holds the map hash, physics version, tick rate and settings.
- Playing it back gives the same run and the same time in every browser and in Node.
- It proves that the run obeys the physics and how long it took. It does not prove that a person played it. Say so wherever a run is called verified.

### Can a person do it?

There are three answers, and "impossible" is not one of them:

1. **Proven by a player.** Someone finished it, and the replay is there.
2. **Proven by the bot.** It finished within the limits of a hand, and the replay is there.
3. **Not proven yet.** With the stage or jump where it got stuck.

The search has the limits of a hand from the start: it tries whole moves, one stage at a time, and joins the stages into one run. After that it can play the easiest way it knows with the errors a person makes. The share of tries that work gives each stage a label: easy, medium or hard. `easy` means that an easy way exists, and that way can be a skip. The labels do not put hard levels in order. See [check.md](check.md).

### Leaderboard

Maps and runs live in a public repository of their own. A map arrives as a pull request, and a workflow checks it. A run arrives as an issue that the game fills in. A workflow plays the replay, and either stores the run and closes the issue or says why not.

Text in an issue or pull request comes from strangers. It never becomes part of a shell command, it is read with a size limit and a schema, the replay has a tick limit, and the workflow has only the permissions it needs. Code from a pull request does not run with write access.

## What has been measured

- **Physics 0.8.0, 27 December 2026.** It has KZTimer's prestrafe, so our own copy of that is gone. A minute of random play in each fixture is the same to the bit as with 0.7.0 in the ten maps without it. `kz-spire` and `kz-wells` changed, because KZTimer's friction and acceleration are now there too.
- **Physics 0.9.0, 28 December 2026.** It brings SimpleKZ. Two minutes of random play in each fixture and the runs through all twelve are the same to the bit as with 0.8.0.
- **Physics 0.10.0, 2 January 2027.** It brings the player of Counter-Strike: Source. 640,000 ticks of random play with the older settings, at 64 and 128 ticks, are the same to the bit as with 0.9.0, and all fixture maps keep their hash. So `PHYSICS_VERSION` stays 0.9.0, and no board starts again.
- **Replays, 27 December 2026.** Seven recorded runs in Chromium, Firefox and WebKit took the same path in 2 of 7 with `@unsurf/cs-movement` 0.6.3. With 0.7.0, and rooms laid out with its `sin` and `cos`, it was 7 of 7.
- **Size.** Those runs take 540 to 10,032 characters as a link. They are bot runs, and a real mouse is likely to need more.
- **Replays in the game, 27 December 2026.** A script played the sample map in Chromium with real key and mouse events. Its link gave the same finish tick and the same checksum in Chromium, Firefox, WebKit and Node. Sizes are in [replay-format.md](replay-format.md).
- **Search without human limits.** With one adapter for all rooms and 40 seconds each, `possible` finished the demo's Bhop, KZ and Surf rooms. It did not finish the four harder levels it was tried on and reached 1% to 32% of the way.
- **Search with human limits.** It finished none of the three easy rooms in 40 or 55 seconds. The demo's trained bots do finish them within such limits, but each one needs a list of moves written by hand.
- **The check, 28 December 2026.** It proved all 12 fixture maps, 10 of them with each of three seeds, and the three rooms for beginners in about a second. The numbers are in [check.md](check.md#what-was-measured).
- **Moments that did not repeat.** `possible` warned of them in three rooms. A plan kept the planned length of a move that was refused, so it was cut at the wrong tick. The fix is in [a pull request](https://github.com/8liam/possible/pull/3). The check in this package has a search of its own and does not use `possible`.

## Things that move

Platforms and boosters came with 0.6.0. The rules are in [map-format.md](map-format.md#platforms). This is why they are so:

- **Where a platform is follows from the ticks since the spawn.** No state means nothing to record, nothing for the bot to copy, and no way for a replay to go another way than the run. The price is that a teleport does not bring back the moment.
- **A jump takes the speed of the platform along.** Counter-Strike players know it so from trains and lifts, and it is what makes jumping from one platform to the next worth learning.
- **A push gives no speed.** Else a platform against a wall would be a cannon, and the best way through a map would be to stand in the wrong place.
- **A booster fills up and never adds.** Boosters in game servers often add speed in each tick, so what they do depends on how long somebody touches them, and on the tick rate. Here it is one number that a map maker can rely on.
- **A platform is one box on one straight line.** Turning ones, ways with corners, and doors that open for a touch were left out. The last would need state in every copy of a player.

## Build order

Each step ends with something that can be checked.

1. **Base.** Game, renderer and rooms code from the demo, one package, tests and CI. *Done when* a map plays in the browser and all checks pass.
2. **Map file.** Format, layout and errors. *Done when* one bhop, one KZ and one curved surf level from the demo are map files, and a recorded run gives the same result in three browsers and Node.
3. **Person check.** The riskiest part, so it starts beside step 2. *Done when* it finishes the demo's Bhop, KZ and Surf rooms within human limits, given nothing but the map file, with several seeds, and ranks levels of known difficulty in the right order. If that can not be reached, write down what was tried and what does work.
4. **Editor.** Parts, blocks, zones, exact editing, undo, playtest, save. *Done when* someone builds, plays and saves a small level of each mode without touching a file, and a technical level from the demo can be rebuilt to the unit.
5. **Replays.** Recording, watching, ghosts and links. *Done when* a run made by hand plays back exactly in another browser.
6. **Command and deploy.** *Done when* the packed package makes a project in an empty folder, and it installs, builds and deploys.
7. **Leaderboard.** *Done when* a real run gets onto the board, and a changed time, a changed input, a wrong map and a hostile issue text are all turned away.
8. **Whole way.** From the command to a run on the board, in three browsers, by someone who follows only the readme.

### Where it stands, 28 December 2026

| Step | Reached | What is missing |
| --- | --- | --- |
| 1 Base | Yes | |
| 2 Map file | Yes. Twelve levels, with a run through each that is the same in three browsers and Node | |
| 3 Person check | In part. It finishes all twelve levels | Its labels do not put hard levels in order. [check.md](check.md#how-hard-it-is) says what does work |
| 4 Editor | Yes | |
| 5 Replays | Yes, with real key events sent by a script | A run by a person in one browser, played in another |
| 6 Command and deploy | Yes. A project made with it runs on the free plan of Vercel | Windows, Yarn 4 |
| 7 Leaderboard | Yes, with real issues on GitHub | |
| 8 Whole way | A tester with only the readme got to the filled-in form for a run | Sending that form while signed in. WebKit gives no page the mouse in the tests, so nobody has played by hand in Safari |
