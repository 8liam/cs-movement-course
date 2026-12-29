# Security

Please do not open an issue for a hole in the security. [Report it in private](https://github.com/8liam/cs-movement-course/security/advisories/new) instead. Only the owner of this repository sees that.

Say what somebody could do with it, and how to try it.

Only the newest version gets fixes.

## What matters most

- **The server of `npm run dev`** writes map files. It should answer only this computer and its own page, take only valid maps, and never leave the folder `maps/`.
- **Maps and runs from other people** are read by the game, by `npx cs-movement-course check` and by the workflows of [`cs-movement-maps`](https://github.com/8liam/cs-movement-maps). None of them may run code, hang a computer or change a file that they should not.
- **The boards.** Nobody should be able to change or remove the run of somebody else, or take over their maps.

A program that writes the keys of a run is not a hole. The boards say themselves that they [do not prove that a person played](docs/leaderboard.md).
