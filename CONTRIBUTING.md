# Contributing

Thanks for looking. You can help without writing code too: a map that the editor or the bot gets wrong is worth a lot.

- **A mistake or an idea**: [open an issue](https://github.com/8liam/cs-movement-course/issues/new/choose).
- **A map for everybody**: that goes to [`8liam/cs-movement-maps`](https://github.com/8liam/cs-movement-maps#send-a-map).
- **How a jump or a surf ramp feels**: the physics is in [`8liam/cs-movement`](https://github.com/8liam/cs-movement).
- **A hole in the security**: [SECURITY.md](SECURITY.md).

## Set it up

You need Node 22.18 or newer. Clone the repository and type `npm install`. `npm run dev` opens a sample map with hops, a pool, a ladder and a surf ramp. Change [`playground/rooms/sample`](playground/rooms/sample) and the page reloads. `?rooms=2` makes a hub with two maps, `?map=kz` opens a level from [`fixtures/maps`](fixtures/maps) or [`fixtures/imported`](fixtures/imported), `?maps=bhop,kz,surf-orbit` makes a course of several, and `?edit=new-bhop` opens the editor.

| Command | What it does |
| --- | --- |
| `npm run dev` | The playground |
| `npm run typecheck` | TypeScript, and a second pass without DOM types for the code that has to run in Node |
| `npm run lint` | oxlint with type information |
| `npm test` | Unit tests, and scripted runs through the sample maps |
| `npm run browsers` | Lays out all fixture maps in Chromium, Firefox, WebKit and Node and compares their hashes, random play and the runs in `fixtures/runs`. It uses the browsers that Playwright has installed. One that is missing is an error. `npm run browsers -- --browsers chromium,firefox` runs only those |
| `npm run build` | The package, in `dist/`. `npm install` does this too |
| `npm run e2e:project` | Packs the package, makes projects from it with npm and pnpm in an empty folder, builds and opens them, saves a map, and checks three maps with the command and in the page. Takes about 20 seconds |
| `npm run e2e:editor` | Uses the editor with mouse and keyboard in three browsers, down to a checked map. Takes about a minute and a half. `-- --part maps` or `-- --part checks` does one half |
| `npm run e2e:check` | Searches runs through seven fixture maps with real threads. Takes less than a minute, and more with `-- --maps all --hard` |
| `npm run e2e:board` | Builds a site with a leaderboard, and watches, races, plays and submits a run in Chromium. GitHub is never asked. Takes about 20 seconds |
| `npm run e2e:viewer` | Opens a site on a phone in Chromium and WebKit: watches the record, pulls the bar, turns the phone, and does without a record and a network. Takes about 20 seconds. `-- webkit` runs only that one |
| `npm run pictures -- fixtures/maps pictures` | Draws a JPEG of each map in the first folder for cards and shared links, into the second one. `PICTURE_BROWSER=chrome` takes the Chrome that is installed |

`/leaks.html` in the playground rebuilds a map 200 times and says whether GPU memory grew.

## Before you start

For a small fix, open a pull request. For anything bigger, open an issue first, so that you do not build something that will not be merged. [docs/plan.md](docs/plan.md) says what was decided and why.

Some changes cost more than they look:

- **What a map or a run plays like.** The hash of a map is made from its geometry, its settings and [the version of the physics](docs/map-format.md#the-hash). If the hash changes, every board starts empty. If a run no longer plays the same way, it is lost. The tests in `fixtures/` catch both. Do not make them pass by writing new fixtures, unless the issue agreed on that.
- **Numbers that differ between browsers.** Whatever lays out a map may not use `Math.sin`, `Math.cos`, `Math.hypot` and others like them. Take `sin` and `cos` from `@unsurf/cs-movement`.
- **The endpoint that saves.** It writes files on the computer of whoever runs `npm run dev`. [docs/project.md](docs/project.md#saving) has its rules.
- **`cs-movement-course/board`.** It reads text from strangers, in a workflow. Everything it takes has a limit and a schema.

## Send a pull request

1. Work on a branch of your fork.
2. Run `npm run typecheck`, `npm run lint` and `npm test`. If you changed the editor, run `npm run e2e:editor` as well. If you changed the command or the files of a project, run `npm run e2e:project`.
3. Add a test that fails without your change.
4. Give the pull request a title like `fix(editor): keep the grid after an undo`. It ends up in the release notes.

If this is your first one here, the checks wait until the owner starts them. They run on Linux and Windows, and on macOS after the merge.

The code has TypeScript in strict mode, without `any`. Texts and numbers that somebody may want to change are in a `*.config.ts` beside the code. The words that people read are short and plain, because many of them do not speak English at home.

By sending code you agree that it is under the [MIT licence](LICENSE).

## Bring out a version

For the owner.

1. In a branch, type `npm version patch --no-git-tag-version` (or `minor`), and merge that.
2. The workflow "Release" sees that npm does not have this version. It runs the tests, packs the package and hands it to npm. It also writes a draft of the release notes.
3. Approve it on [npmjs.com](https://www.npmjs.com/package/cs-movement-course) under "Staged Packages", with the second factor. Until then nobody can install it. "Reject" throws it away.
4. The release on GitHub becomes public within six hours. Start "Release" by hand for it to happen at once.

If the physics or the rules of the board changed, [`cs-movement-maps`](https://github.com/8liam/cs-movement-maps#update-the-game) needs the new version too.

There is no npm token anywhere. In the settings of the package on npm, "Trusted Publisher" names this repository and the file `release.yml`, and allows it only to stage. npm drops that entry if the first version does not come through within two days.
