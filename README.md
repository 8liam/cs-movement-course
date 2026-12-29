# cs-movement-course

Build your own Counter-Strike movement map in the browser: bhop, surf or KZ. Play it as you build, let a bot find out whether it can be done, and put it online for free.

## 1. Make a project

You need [Node](https://nodejs.org) 22.18 or newer, git, and a computer with a mouse.

```sh
npx cs-movement-course my-map
```

It asks which kind of map you want, makes the folder `my-map` and installs what it needs.

## 2. Build your map

```sh
cd my-map
npm run dev
```

Open the address it prints. You are in the editor, in a small map that already works.

- **Parts** are on the left: blocks, ramps, ladders, water and text. Click one or drag it into the map. Drag its handles, or type exact numbers on the right.
- **Zones** are boxes you draw: start, stage, finish and reset. Click one, then drag over the floor.
- **P** plays the map from the spawn, and P again brings you back. The button "Keys" lists all other keys.
- Every change is saved by itself, in `maps/my-map.json`.

The [guide to the editor](docs/editor.md) shows the rest, from ramps that join exactly to stages.

## 3. Find out if it can be done

Press **B** in the editor, then "Check it". A bot looks for a way from the spawn to the finish that a hand could do. When it finds one, you can watch it.

| It says | What it means |
| --- | --- |
| Done by a player | Somebody finished this map in your browser |
| Done by the bot | There is a way. It may be a skip you did not mean, so watch it |
| Not shown yet | The bot found nothing in this time. A person may still do it |

"How hard is it?" gives easy, medium or hard. Take that as a hint: on hard maps it is often wrong. In the terminal, `npx cs-movement-course check` does the same for all your maps. [docs/check.md](docs/check.md) says how far the answers can be trusted.

## 4. Put it online

The free plan of [Vercel](https://vercel.com) is enough, and there is nothing to set up.

1. Put the folder `my-map` into a repository on GitHub. The readme in that folder has the commands.
2. In Vercel, choose Add New, then Project, and pick the repository.
3. Press Deploy.

To see the finished site on your own computer first, type `npm run build` and then `npm run preview`.

## 5. Runs and the leaderboard

Every run is recorded. After a best run a card tells you what place it would get, and Enter sends it to the leaderboard. Press V to watch your best run, or Esc for the menu: there you can copy it as a link, save it as a file, or race it as a ghost.

To give your map a leaderboard, send its file to [`8liam/cs-movement-maps`](https://github.com/8liam/cs-movement-maps) as a pull request, in a folder with your name on GitHub: `maps/your-name/my-map.json`, in lower case. Your map can have the same name as somebody else's. After that, runs can be sent. That needs a GitHub account: the form is filled in, and you press "Create". You can update the map later in the same way: if it plays in another way then, it is version 2, with an empty board. A workflow plays the run again before it gets a place, which proves that the keys lead to the finish, not that a person pressed them. More is in [docs/leaderboard.md](docs/leaderboard.md).

## More to read

| | |
| --- | --- |
| [Projects](docs/project.md) | The files of a project, all commands, how saving is kept safe |
| [The editor](docs/editor.md) | How to build with it |
| [Map files](docs/map-format.md) | The JSON of a map, to write one by hand |
| [The package](docs/package.md) | The game, the editor and the simulation in your own code, and maps in TypeScript |
| [The code of the editor](docs/editor-code.md) | How it is built, and how to add a tool |
| [Replays](docs/replay-format.md) | What is in a run |
| [Plan](docs/plan.md) | What was decided, and what was measured |

## Work on this repository

Clone it and type `npm install`. `npm run dev` opens a sample map with hops, a pool, a ladder and a surf ramp. Change [`playground/rooms/sample`](playground/rooms/sample) and the page reloads. `?rooms=2` makes a hub with two maps, `?map=kz` opens a level from [`fixtures/maps`](fixtures/maps), `?maps=bhop,kz,surf-orbit` makes a course of several, and `?edit=new-bhop` opens the editor.

| Command | What it does |
| --- | --- |
| `npm run dev` | The playground |
| `npm run typecheck` | TypeScript, and a second pass without DOM types for the code that has to run in Node |
| `npm run lint` | oxlint with type information |
| `npm test` | Unit tests, and scripted runs through the sample maps |
| `npm run browsers` | Lays out all fixture maps in Chromium, Firefox, WebKit and Node and compares their hashes, random play and the runs in `fixtures/runs`. It uses the browsers that Playwright has installed. One that is missing is an error. `npm run browsers -- --browsers chromium,firefox` runs only those |
| `npm run build` | The package, in `dist/`. `npm install` does this too |
| `npm run e2e:project` | Packs the package, makes projects from it with npm and pnpm in an empty folder, builds and opens them, saves a map, and checks three maps with the command and in the page. Takes about 20 seconds |
| `npm run e2e:editor` | Uses the editor with mouse and keyboard in three browsers, down to a checked map. Takes about a minute and a half |
| `npm run e2e:check` | Searches runs through six fixture maps with real threads. Takes less than a minute, and more with `-- --maps all --hard` |
| `npm run e2e:board` | Builds a site with a leaderboard, and watches, races, plays and submits a run in Chromium. GitHub is never asked. Takes about 20 seconds |

`/leaks.html` in the playground rebuilds a map 200 times and says whether GPU memory grew.

## Licence

[MIT](LICENSE), for the code in this repository.

The movement physics is [`@unsurf/cs-movement`](https://github.com/8liam/cs-movement), which this package depends on and does not contain. That one is not MIT: parts of it are ported from Valve's code, and its [notice](https://github.com/8liam/cs-movement/blob/main/NOTICE) says that no licence is granted for those.
