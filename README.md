# cs-movement-course

Build your own Counter-Strike movement map, play it in the browser, check that a person can finish it, and put it online.

**This is an early base and it is not on npm yet.** What works now: the command that makes a project, and maps as JSON files or written in TypeScript, played in the browser and simulated in Node. Runs are recorded, and you can watch them, race the best one as a ghost, and share them as a link or a file. There is a [map editor](docs/editor.md) for the browser: ramps that chain, rows and copies, corners, measuring, zones, stages and warnings. A [check](docs/check.md) looks for a run through a map that a hand can do: `npx cs-movement-course check`.

## Try it

You need Node 22.18 or newer, and a computer with a mouse and WebGL 2.

```sh
git clone https://github.com/8liam/cs-movement-course.git
cd cs-movement-course
npm install
npm run dev
```

Vite prints an address. It opens a small sample map with hops, a pool, a ladder and a surf ramp. Add `?rooms=2` to the address to get two maps and a hub with a portal to each.

The sample is in [`playground/rooms/sample`](playground/rooms/sample). Change it and the page reloads.

The levels in [`fixtures/maps`](fixtures/maps) are map files. `?map=kz` opens one of them, and `?maps=bhop,kz,surf-orbit` makes a course of several.

## Make a project

Once the package is on npm, this is all it takes:

```sh
npx cs-movement-course my-map
```

It asks which kind of map you want, makes a folder and installs what it needs. `npm run dev` then opens your map, and the project can go to Vercel as it is. Until then, make one from a packed file:

```sh
npm pack
npx --package=./cs-movement-course-0.0.0.tgz cs-movement-course ../my-map --package ./cs-movement-course-0.0.0.tgz
```

[docs/project.md](docs/project.md) says what is in a project, how saving is kept safe, and why the versions are what they are.

## The package

There are five entries to use, and the command `cs-movement-course`. (`page` and `workshop` are what the plugin puts on a page.)

| Import | Runs in | What it has |
| --- | --- | --- |
| `cs-movement-course` | Node and browsers | Building maps and simulating them, tick by tick. No DOM and no three.js |
| `cs-movement-course/client` | Browsers, through a bundler such as Vite | `startCourse`, which puts the whole game on the page |
| `cs-movement-course/editor` | Browsers, through a bundler | `startEditor`, the map editor. A project has it by itself while you work on it, and a finished site never does |
| `cs-movement-course/board` | Node | Judges runs from GitHub issues and keeps [leaderboards](docs/leaderboard.md) as files |
| `cs-movement-course/vite` | Node | `course()`, the Vite plugin that makes a site from a folder of maps |

### Map files

A map file is JSON, described in [docs/map-format.md](docs/map-format.md). `readMap` gives the map, or everything that is wrong with the file in plain words.

```ts
import { layMap, mapHash, readMap, roomOf } from 'cs-movement-course';
import { startCourse } from 'cs-movement-course/client';

const reading = readMap(text);
if (reading.ok) {
  await startCourse({ rooms: [roomOf('my-map', reading.map)], title: 'My map' });
  console.log(mapHash(layMap(reading.map)));
} else {
  for (const { message } of reading.problems) console.error(message);
}
```

`emptyMap(mode)` is a small map to begin with, `writeMap` turns a map back into the text of its file, and `layPart` lays out one part alone. `mapHash` names one version of a map as it is played: moving a wall changes it, fixing a typo in a sign does not.

### Maps in TypeScript

A map can also be a `RoomDefinition`: its size, its movement settings, where the player starts, and a `build` function that places the parts.

```ts
import { startCourse } from 'cs-movement-course/client';
import { FREE_MOVEMENT, buildShell } from 'cs-movement-course';
import type { RoomDefinition } from 'cs-movement-course';

const bounds = { min: [-400, -16, -1600], max: [400, 400, 0] } as const;

const first: RoomDefinition = {
  id: 'first',
  title: 'First',
  goal: 'Reach the other end.',
  hint: 'Hold W.',
  settings: FREE_MOVEMENT,
  score: 'time',
  mode: 'bhop',
  bounds,
  killY: -300,
  mist: { top: -256, bottom: -512 },
  spawn: { at: [0, 0, -60], yaw: 0 },
  build: (builder) => {
    buildShell(builder, bounds, { wallBottom: -16, wallTop: 400 });
    builder.box([-384, -16, -1584], [384, 0, -16], 'floor');
    builder.zone('start', [-384, 0, -200], [384, 100, -16]);
    builder.zone('finish', [-384, 0, -1500], [384, 100, -1300]);
  },
};

const course = await startCourse({ rooms: [first], title: 'My map' });
```

With one map the player starts in that map. With two or more there is a hub first, in the order you gave. `startCourse` gives back `openRoom(id)` and `dispose()`, or `null` on a device that can not play.

Every map has a physics world of its own at the origin. A map is the same alone and next to others, and so is a run with the same inputs. Portals only stand in the hub. `H` or the menu leads back there.

## Runs

Every run is recorded as keys and view, with no positions in it. The [replay format](docs/replay-format.md) says how.

| In the game | What it does |
| --- | --- |
| V | Watches your best run of this map, and stops watching |
| Copy link, Save file, Open a run | In the menu. A file can also be dropped on the page |
| Settings, Ghost | Shows your best run beside you while you play |

In Node, `playReplay` plays a run again and gives its time:

```ts
import { buildRoom, decodeReplay, mapHash, playReplay } from 'cs-movement-course';

const replay = await decodeReplay(text);
const room = buildRoom(first);
const { finished, seconds } = playReplay(room, replay, { hash: mapHash(room) });
```

A replay of another map or another version of the physics is an error. A run that finishes proves that its keys lead to the finish. It does not prove that a person pressed them.

`playReplay` is for watching. For a leaderboard use `judgeRun(room, replay, { hash })`, which also refuses what the game would never record, and says why.

## Leaderboard

A site shows the best runs of each map that is in [`8liam/cs-movement-maps`](https://github.com/8liam/cs-movement-maps). You can watch them, race one as a ghost, and submit your own with a GitHub account. A workflow there plays every run again before it gets a place. That proves that the keys lead to the finish, not that a person pressed them.

`leaderboard` in `course.config.ts` names another repository, or is `false` for none. [docs/leaderboard.md](docs/leaderboard.md) says how it works and what it does not stop.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | The playground |
| `npm run typecheck` | TypeScript, and a second pass without DOM types for the code that has to run in Node |
| `npm run lint` | oxlint with type information |
| `npm test` | Unit tests, and scripted runs through the sample maps |
| `npm run browsers` | Lays out all fixture maps in Chromium, Firefox, WebKit and Node and compares their hashes, random play and the runs in `fixtures/runs`. It uses the browsers that Playwright has installed. One that is missing is an error. `npm run browsers -- --browsers chromium,firefox` runs only those |
| `npm run build` | The package, in `dist/` |
| `npm run e2e:project` | Packs the package, makes projects from it with npm and pnpm in an empty folder, builds and opens them, saves a map, and checks three maps with the command and in the page. Takes about 20 seconds |
| `npm run e2e:check` | Searches runs through six fixture maps with real threads. Takes less than a minute, and more with `-- --maps all --hard` |
| `npm run e2e:board` | Builds a site with a leaderboard, and watches, races, plays and submits a run in Chromium. GitHub is never asked. Takes about 20 seconds |

`/leaks.html` in the playground rebuilds a map 200 times and says whether GPU memory grew.

## Licence

[MIT](LICENSE), for the code in this repository.

The movement physics is [`@unsurf/cs-movement`](https://github.com/8liam/cs-movement), which this package depends on and does not contain. That one is not MIT: parts of it are ported from Valve's code, and its [notice](https://github.com/8liam/cs-movement/blob/main/NOTICE) says that no licence is granted for those.
