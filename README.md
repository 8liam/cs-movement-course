# cs-movement-course

Build your own Counter-Strike movement map in the browser, play it, check that a person can finish it, and put it online.

**Nothing to install yet.** This repository was just started. The plan is in [docs/plan.md](docs/plan.md).

This is how it will work:

```sh
npx cs-movement-course my-map
cd my-map
npm run dev
```

That opens an editor with your map in it. You place blocks, surf ramps, ladders, water and trigger zones, press one key to play, and press it again to go on building. The project is yours, and it deploys to Vercel as it is.

## Built on

- [`@unsurf/cs-movement`](https://github.com/8liam/cs-movement): the movement physics.
- [`@unsurf/possible`](https://github.com/8liam/possible): the search that looks for a way through a map, and for shortcuts.

You can play the kind of levels this is for at [cs-movement.unsurf.sh](https://cs-movement.unsurf.sh).

## Licence

[MIT](LICENSE), for the code in this repository. It depends on `@unsurf/cs-movement`, which is not all under an open licence: parts of it are ported from Valve's code, and its [notice](https://github.com/8liam/cs-movement/blob/main/NOTICE) says that no licence is granted for those.
