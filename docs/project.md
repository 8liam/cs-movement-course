# Projects

What `npx cs-movement-course my-map` makes, and how the package works on it.

## What is in one

| File | What it is |
| --- | --- |
| `maps/my-map.json` | The first map: `emptyMap` of the mode that was picked, with the title of the project |
| `course.config.ts` | The title of the site, and the [leaderboard](#the-leaderboard) if it is not the shared one |
| `package.json` | Three scripts and three packages |
| `README.md` | For the owner: start, edit, check, a second map, deploy, leaderboard, update |
| `.gitignore` | What stays out of git: packages, the built site, removed maps |

There is no `index.html` and no `vite.config.ts`, because the package can supply both. An owner who wants them writes them, and then theirs are used:

- An `index.html` needs `<script type="module" src="/@cs-movement-course/page.js"></script>`.
- A `vite.config.ts` needs the plugin: `import { course } from 'cs-movement-course/vite'` and `plugins: [course()]`.

## The command

`cs-movement-course [folder]` asks for the name and the mode when they are missing. With `--yes`, or without a terminal, it asks nothing and takes "My map" and bhop. `--mode`, `--no-install` and `--package` are in `--help`.

- The last part of the folder may be a title. "Über Hop" becomes the folder, the package and the map `uber-hop`, and stays the title. A folder that exists keeps its name.
- A path with a `#` or a `?` in it is refused, because Vite serves an empty page from there. `dev`, `build` and `preview` refuse it too.
- A folder with anything in it is refused before a byte is written. `.git` and the files that systems put there by themselves do not count.
- It installs with the package manager that started it, which says so in `npm_config_user_agent`.
- It runs `git init`, unless git is missing or the folder is in a repository already.
- Exit codes: 0 worked, 1 did not, 2 typed wrongly, 130 stopped by the person.

`cs-movement-course dev`, `build` and `preview` run Vite with the plugin. They are the scripts of a project.

`cs-movement-course check [map]` looks for a run through a map that a hand can do. The map is the name of its file without `.json`. Without a name it checks all of them, one after the other. What its answers mean is in [check.md](check.md).

| Option | What it does | Without it |
| --- | --- | --- |
| `--patience <seconds>` | When it gives up on a map | 120 |
| `--seed <number>` | Searches with other random numbers | 1 |
| `--threads <number>` | Searches at once | One less than the computer has cores, at most 8 |
| `--hard` | Also measures how hard each stage is | It does not |
| `--save` | Writes the run to `<map>.replay.json` in the project, over an older one of that name. The game can open it | It writes nothing |

It ends with 0 when it finds no run, because that says nothing certain about the map. It ends with 1 when a file is no good map, or has no start or no finish.

`--package <spec>` or `CS_MOVEMENT_COURSE_PACKAGE` takes the package from another place, such as `github:8liam/cs-movement-course` or a file from `npm pack`. From GitHub it is built while it is installed. A project that has a file as its package only builds where that file is.

## Versions

`cs-movement-course` and `@unsurf/cs-movement` are exact versions in a project.

The plan said "the newest physics when the project is made". That can not be right by itself. The package depends on one exact version of the physics, and the hash of every map says [which physics it is for](map-format.md#the-hash). A project with a newer one would have two copies, the game would still play with the older, and the number in `package.json` would be a lie. So a new project gets the version its `cs-movement-course` depends on. New physics arrives with a new version of this package, after the tests here have run with it.

An update of `cs-movement-course` can leave the old number behind. Then `dev`, `build` and `preview` say so and print the command that puts it right. The game plays with the right one in any case.

## The plugin

It reads every `maps/*.json` with `readMap`. What is wrong is told in the terminal and on the page, with the file and the part. A build stops at it. Warnings do not stop anything.

In development, `/` is the editor with the first map, `/#second` with another one, and `/?play` is the site as others will see it. F2 goes from one to the other and stays with the same map. The game loads again when a file changes. The editor is told, and decides for itself.

In a build there is one script with the game and one small file for each map. The scripts for the two cases are written separately (`src/vite/page.ts`), so a build never names the editor. `src/vite/build.test.ts` looks at the list of modules, and `npm run e2e:project` searches the finished files.

## The leaderboard

`leaderboard` in `course.config.ts` is a repository on GitHub, written as `'owner/repository'`. It is `'8liam/cs-movement-maps'` when left out, and `false` turns it off, together with the button "Publish" in the editor. Anything else is an error that stops a build. A site asks `raw.githubusercontent.com` for the board of a map when it is opened, and so does `/?play` while you work on it. [leaderboard.md](leaderboard.md) has the rest.

## Saving

The editor keeps maps through the `MapStore` in `src/lib/map-store`. Its other end is an endpoint of the development server at `/__cs-movement-course/maps`. Because that writes files, each of these has to hold:

- The connection comes from this computer.
- `Host` is `localhost`, `127.0.0.1` or `[::1]`, or a name in `server.allowedHosts`. When that is `true`, no other name counts, because then a foreign name that points at this computer would do.
- `Origin` is there and is the same place as `Host`. For a name in `allowedHosts` it may be https, because a proxy may stand in front.
- The secret of this start of the server is in a header. The page gets it from the plugin, and it changes with every start. No other site can read the page, because the plugin turns off the CORS headers that Vite sends to every server on the same computer. A `server.cors` of your own is left alone.
- It is a `POST` with JSON of at most twice the size of a map, in one of six known forms.

Then the folder has rules of its own (`src/lib/map-folder`):

- A name has to be a good id for a map, and none that Windows keeps for devices.
- Links are not followed, neither `maps` itself, nor a file, nor the trash.
- Only a valid map is written. It goes to a new file first, which then takes the place of the old one.
- Each change names the revision it was made on, a hash of the file. When the file is another by now, nothing is written.
- Changes happen one after the other. Another program that writes in the same instant, between the look and the write, can still lose its change.
- A removed map goes to `maps/.trash/` with the time in its name.

Two things it does not keep out:

- A program that runs as the same user. It can write the files without any endpoint.
- Whoever a proxy lets in. A name in `allowedHosts` means that everyone who can open that address can edit the maps.

## Vercel

Nothing has to be set, and there is no `vercel.json`. In December 2026 Vercel works like this:

- It takes a project for a Vite project when `vite` is in the `dependencies` or `devDependencies` of its own `package.json` ([source](https://github.com/vercel/vercel/blob/main/packages/frameworks/src/frameworks.ts)). So `vite` has to be listed in a project. It is an optional peer of this package, and the scripts use the copy of the project.
- It then runs the `build` script and serves `dist` ([docs](https://vercel.com/docs/builds/configure-a-build)).
- `engines.node` picks the major version of Node. `>=22.18` gives the newest it has, 26 ([docs](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)).
- The lock file picks the package manager ([docs](https://vercel.com/docs/package-managers)). Yarn 2 and newer need one more step there, because Vercel takes Yarn 1 for every `yarn.lock`.
- The rewrite its docs give for single pages is not needed: a map is after the `#` in an address, and that never reaches the server.
