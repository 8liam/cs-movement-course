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

- **Parts** are on the left: blocks, ramps, ladders, water, moving platforms, boosters and text. Click one or drag it into the map. Drag its handles, or type exact numbers on the right.
- **Zones** are boxes you draw: start, stage, finish and reset. Click one, then drag over the floor.
- **P** plays the map from the spawn, and P again brings you back. The button "Help" at the bottom lists all other keys.
- Every change is saved by itself, in `maps/my-map.json`.

The [guide to the editor](docs/editor.md) shows the rest, from ramps that join exactly to stages.

## 3. Find out if it can be done

Press **B** in the editor, then "Let the bot try". A bot looks for a way from the spawn to the finish that a hand could do. When it finds one, you can watch it.

| It says | What it means |
| --- | --- |
| Done by a player | Somebody finished this map in your browser |
| Done by the bot | There is a way. It may be a skip you did not mean, so watch it |
| No way found | The bot found nothing in this time. A person may still do it |

"How hard is it?" gives easy, medium or hard. Take that as a hint: on hard maps it is often wrong. In the terminal, `npx cs-movement-course check` does the same for all your maps. [docs/check.md](docs/check.md) says how far the answers can be trusted.

## 4. Put it online

The free plan of [Vercel](https://vercel.com) is enough, and there is nothing to set up.

1. Put the folder `my-map` into a repository on GitHub. The readme in that folder has the commands.
2. In Vercel, choose Add New, then Project, and pick the repository.
3. Press Deploy.

To see the finished site on your own computer first, type `npm run build` and then `npm run preview`.

## 5. Runs and the leaderboard

To give your map a leaderboard, press **Publish** in the editor. You need a GitHub account.

1. The dialog says what the map still lacks. Type your name on GitHub and press "Publish on GitHub".
2. GitHub opens with your map in it. Press "Propose changes" there, and then "Create pull request". The dialog lists each step.
3. A check reads the map, and a person merges it into [`8liam/cs-movement-maps`](https://github.com/8liam/cs-movement-maps). A few minutes later everybody can play it.

To update the map, press Publish again. If it plays in another way then, it is version 2, with an empty board. You can also [send the file by hand](https://github.com/8liam/cs-movement-maps#send-a-map).

Every run is recorded. After a best run a card tells you what place it would get, and Enter sends it to the leaderboard. Press V to watch your best run, or Esc for the menu: there you can copy it as a link, save it as a file, or race it as a ghost.

On a phone the same address shows the record being played, because playing needs a mouse and a keyboard.

At every stage the game says how far ahead or behind you are, against the run you race, your best one or the record. Press G for the strafe trainer: it shows the sync of your last jump, and a tip when the jump was bad. [Playing](docs/playing.md) says what that means.

To send a run you need a GitHub account: the form is filled in, and you press "Create". A workflow plays the run again before it gets a place, which proves that the keys lead to the finish, not that a person pressed them. More is in [docs/leaderboard.md](docs/leaderboard.md).

## More to read

| | |
| --- | --- |
| [Projects](docs/project.md) | The files of a project, all commands, how saving is kept safe |
| [Playing](docs/playing.md) | Times at the stages, the strafe trainer, and what the numbers mean |
| [The editor](docs/editor.md) | How to build with it |
| [Map files](docs/map-format.md) | The JSON of a map, to write one by hand |
| [The package](docs/package.md) | The game, the editor and the simulation in your own code, and maps in TypeScript |
| [The code of the editor](docs/editor-code.md) | How it is built, and how to add a tool |
| [How it looks](docs/design.md) | Sizes, colours, and what a button has to say |
| [Replays](docs/replay-format.md) | What is in a run |
| [Plan](docs/plan.md) | What was decided, and what was measured |

## Help

Something is wrong, or you have an idea: [open an issue](https://github.com/8liam/cs-movement-course/issues/new/choose). To change the code, read [CONTRIBUTING.md](CONTRIBUTING.md). A hole in the security goes through [SECURITY.md](SECURITY.md) and not into an issue.

## Licence

[MIT](LICENSE), for the code in this repository.

The movement physics is [`@unsurf/cs-movement`](https://github.com/8liam/cs-movement), which this package depends on and does not contain. That one is not MIT: parts of it are ported from Valve's code, and its [notice](https://github.com/8liam/cs-movement/blob/main/NOTICE) says that no licence is granted for those.
