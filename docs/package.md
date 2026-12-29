# The package

For whoever writes code with it. To make a map you need none of this: see the [readme](../README.md).

There are five entries to use, and the command `cs-movement-course`. (`page` and `workshop` are what the plugin puts on a page.)

| Import | Runs in | What it has |
| --- | --- | --- |
| `cs-movement-course` | Node and browsers | Building maps and simulating them, tick by tick. No DOM and no three.js |
| `cs-movement-course/client` | Browsers, through a bundler such as Vite | `startCourse`, which puts the whole game on the page |
| `cs-movement-course/editor` | Browsers, through a bundler | `startEditor`, the map editor. A project has it by itself while you work on it, and a finished site never does |
| `cs-movement-course/board` | Node | Judges runs from GitHub issues and keeps [leaderboards](leaderboard.md) as files |
| `cs-movement-course/vite` | Node | `course()`, the Vite plugin that makes a site from a folder of maps |

## Map files

A map file is JSON, described in [map-format.md](map-format.md). `readMap` gives the map, or everything that is wrong with the file in plain words.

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

## Maps in TypeScript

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

With one map the player starts in that map. With two or more there is a hub first, in the order you gave. `startCourse` gives back `openRoom(id)` and `dispose()`, or `null` in a browser without WebGL 2.

Without a mouse, as on a phone, it shows the runs of the maps instead of the game: the record of the leaderboard, or a flight around the map when there is none. That needs no option. Put `viewport-fit=cover` into the viewport of your page, and it uses the whole screen of a phone with a notch.

Every map has a physics world of its own at the origin. A map is the same alone and next to others, and so is a run with the same inputs. Portals only stand in the hub. `H` or the menu leads back there.

## Runs

Every run is recorded as keys and view, with no positions in it. The [replay format](replay-format.md) says how.

In Node, `playReplay` plays a run again and gives its time:

```ts
import { buildRoom, decodeReplay, mapHash, playReplay } from 'cs-movement-course';

const replay = await decodeReplay(text);
const room = buildRoom(first);
const { finished, seconds } = playReplay(room, replay, { hash: mapHash(room) });
```

A replay of another map or another version of the physics is an error. A run that finishes proves that its keys lead to the finish. It does not prove that a person pressed them.

`playReplay` is for watching. For a leaderboard use `judgeRun(room, replay, { hash })`, which also refuses what the game would never record, and says why.
