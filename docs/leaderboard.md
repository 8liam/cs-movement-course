# Leaderboard

Maps and runs live in a repository on GitHub, [`8liam/cs-movement-maps`](https://github.com/8liam/cs-movement-maps) unless a project names another. A map comes in as a pull request, a run as an issue. A workflow plays the run again and puts it on the board. There is no server, no database and no secret.

**What a place on the board means.** The keys of the run lead to the finish by the rules, in that many ticks. It does not mean that a person pressed them. A script can write keys too, and nothing here can tell. The board file, the game and the answer to an issue all say this.

## In the game

`course.config.ts` has the setting:

```ts
export default defineCourse({
  title: 'My maps',
  leaderboard: 'someone/their-maps',
});
```

It is `8liam/cs-movement-maps` when left out. `false` turns it off, and then nobody is asked for a board. With `startCourse` in your own code it is the option `leaderboard`, and off when left out.

The menu shows the ten best runs of the map. Watch plays one through the eyes of its player. Race puts one beside you as a ghost in the place of your own best run, also when the ghost is off in the settings. A map with checkpoints has two lists, Pro for runs without a teleport and TP for the others. Every other map has one.

At each stage and at the finish the game says how far ahead or behind the player is. Whoever has no run of their own there and races nobody is compared with the record, and for that the game reads the file of that run once: see [playing.md](playing.md#the-time-at-a-stage).

### On a phone

Playing needs a mouse and a keyboard. Without a mouse the same address shows the record of the map, first of Pro and then of TP. You can pull the bar to any moment, watch slower or faster, look from the eyes of the player or from behind, and pick another run of the board. The phone plays the keys of the run again, as the check does, and a run that does not give the time on the board is not shown. While nobody has finished the map, or without a network, it flies around the map.

An address with `#run=` shows that run, also when it is not on the board.

### Sending a run

After a best run a card stays over the game until the player goes on. It says how much faster the run is and what place it would get. Enter sends it, and so does "Submit" beside the run in the menu. That opens the form on GitHub with the map and the run filled in, and the player only has to press "Create" there.

GitHub refuses long addresses: on 29 December 2026 it took one of 6,000 characters and answered one of 7,000 with an error. So a run that would make the address longer than 5,000 characters goes through the clipboard, and has to be pasted into the form. A run of more than 65,000 characters does not fit into an issue, and the game says so before it opens anything. By the measurements in [replay-format.md](replay-format.md#how-long-a-link-gets) that is between five and a half and nine and a half minutes of a hand that never rests.

The game does not know whether the button on GitHub was pressed. It asks for the board once a minute for 20 minutes, as long as the page is open, and says when the run is there. It knows it by its keys, not by a name. From then on it also knows which runs on the boards are of this player: it keeps the number of the account in the storage of the browser, and offers no run that is not faster than the one that is there. After that it points to the issues of the player, where the answer is.

### Sending a map

"Publish" in the editor opens GitHub with the map, and the person makes the pull request there. The editor has no token and signs nobody in. It never knows whether the buttons on GitHub were pressed.

| | Page of GitHub | How the map gets there |
| --- | --- | --- |
| A new map | `/new/main?filename=maps/some-one/hops.json&value=...` | In the address, and in the clipboard as well |
| A new map that makes the address longer than 5,000 characters | The same without `value` | Clipboard |
| A map that is there | `/edit/main/maps/some-one/hops.json` | Clipboard, over all of the old text |

Most maps are too long for an address: a new one from the editor takes about 1,100 characters, and the smallest in `fixtures/maps` 4,760. If the browser does not allow copying, the dialog shows the text to copy by hand.

The page for uploads is not used. On 29 December 2026 it said "File uploads require push access to this repository", so it is of no use to the people this is for. The docs of GitHub [say](https://docs.github.com/en/repositories/working-with-files/managing-files/creating-new-files) that it makes a fork for somebody who may not write, but they do not list `filename` and `value`. GitHub [wrote about `filename`](https://github.blog/2012-12-05-creating-files-on-github/) in 2012. The map is in the clipboard in every case, so a change of `value` costs one more step and no more.

Whoever may write to the repository sees another question after "Commit changes...": choose "Create a new branch" there, or the map goes to `main` without a check.

Before that, the dialog looks at what the check of the pull request would refuse: a missing start or finish, too many solids in one place, a name that can not be, and a map whose board belongs to another. It does not know the numbers of accounts, so the check can still say no. That nobody finished the map is only advice, because the check can not know it either.

It reads the file of the map, `maps.json` and the boards of both versions, each up to a limit and checked, and only when it is open and both names are typed. The hashes of the two files say whether the update is a new version.

With `leaderboard: false` there is no button. Such a project asked not to use the shared repository, and the dialog would ask GitHub about it. With another repository the button goes there, and the dialog names the file on GitHub, because the site only has pages for the shared one.

### Finding a board

A map belongs to a board by its hash and not by its name, so `my-map` in a project finds its board under any name. Above the runs stands whose map it is, and which [version](#versions-of-a-map) of it. Without a board, without a network or with a file that is not as it should be, there is one line in the menu and the game goes on.

### Where the files are read from

Looked at on 27 December 2026:

| Source | For other pages | How old a file may be |
| --- | --- | --- |
| `raw.githubusercontent.com` | `access-control-allow-origin: *`, also on a 404 | `max-age=300`, so 5 minutes. A 404 is kept as long |
| `cdn.jsdelivr.net/gh/...@main` | `*` | `max-age=604800, s-maxage=43200`: 12 hours at the CDN, 7 days in a browser |

The first one is used. GitHub limits how much one address may ask of it and then answers 429, which the game treats like no network. The game keeps a board for the same 5 minutes. The address of a player reaches GitHub when a map with a leaderboard is opened. No cookie and no address of the page goes along.

Every file is read up to a size limit (256 KB for a board, 128 KB for a run), checked with zod, and only ever put on the page as text. A run from the board has to be the one that was asked for. It is played before it is shown, and has to give the time that its file says.

## Files in a board repository

| File | What it is |
| --- | --- |
| `maps/<owner>/<map>.json` | The maps, in a folder for each person. The files are as in a project |
| `boards/<hash>.json` | Made by a workflow: the map and its version, up to 100 runs for each list, and how many there are |
| `runs/<hash>/<list>/<person>.json` | The best run of a person in a list, with the replay in it |
| `owners/<owner>.json` | The number of the account that the folder in `maps/` belongs to |
| `runs/<hash>/removed.json` | Prints of runs that a maintainer took away, so that they are not sent again |
| `people/<person>.json` | How many runs of a person were stored on their last day |

`<hash>` is the [hash of the map](map-format.md#the-hash), `<person>` the number that GitHub gives an account. It stays when somebody changes their name. The lists are `64`, `66`, `100` and `128`, and the same four with `-teleports`: the tick rate, and whether the run has a teleport. A map has [one tick rate](map-format.md), so it only ever fills one or two of them. The others are from when players chose the rate, and stay so that older versions of the game can read a board. The lists for 66 and 100 came later and are only in a file when they have a run.

A board is made from the runs alone. Of two runs with as many ticks, the one that was stored first stands first. `order` in the file of a run says which that was. The number of the issue does not, because an old issue can be edited to bring a new run.

### Versions of a map

A map can be changed as often as its maker likes. It keeps its name, and the versions are counted: the first is 1.

- A new version is any change that gives the map another [hash](map-format.md#the-hash), such as a wall that moved by one unit. It starts with an empty board. The runs from before do not count on it, because the same keys may lead somewhere else now.
- A new title, the text of a sign or another colour is no new version. The board stays as it is.
- Only the board of the newest version is open. An older board that has a run on it stays as a file, with `"isOpen": false`, and so do its runs. An older board that nobody has a run on is deleted, so trying things out leaves nothing behind.
- Putting an older version back opens its board again, with its number and its runs. When nobody had a run on it, there is no such board any more, and it counts as a new version.
- A folder with another name does not start the numbers again, as long as it belongs to the same account.
- A board that can not be read is made again when nobody has a run on it. One with runs is left to a maintainer, because its number and its owner are only in that file: take it back from the history. Until then no map of that person gets a new board, because its number may depend on the lost one.
- An update of the game that changes how older maps play, or the rules, is a new version of every map too.

The check of a pull request says which version it makes, and how many runs stop counting with it. The number is `mapVersion` in the file of the board. Boards made before 0.4.0 of this package get theirs the next time that "Boards" runs. The game has no list of the old versions yet. A site that still has an old version of the map shows its board if there is one, and can not submit to it.

### Names of maps

`<owner>` is the name of a person on GitHub in lower case, because GitHub sees no difference between `Some-One` and `some-one`. The whole name of a map is `<owner>/<map>`, such as `some-one/long-bend`. So two people can both have a `long-bend`, and one person can not have two. In a project a map has no owner and is only called `long-bend`.

The check of a pull request takes only maps in the folder of whoever opened it. A maintainer can still merge another one by hand, for a map that two people made, say.

A name on GitHub can change and then go to somebody else, and the number of an account can not. So the workflow "Boards" writes the number down in `owners/<owner>.json` when a folder is new, and never changes it. The check looks at both: whoever takes a name that was given up can not touch the maps of the one who had it.

When somebody changes their name, a maintainer renames their folder in `maps/`. The boards go by the hash, so every run stays, and "Boards" writes the new name into them, the closed ones too. The old file in `owners/` stays, and keeps the old name closed. To give that name to its new holder, delete the file by hand, but only after "Boards" ran with the renamed folder. Before that nothing else says whose the old boards are.

A map that lies in `maps/` itself, or in a folder with another kind of name, gets no board. The workflow "Boards" makes all the others, says what is wrong and then fails, so that somebody looks at it. It does the same for a map that can not be read, and leaves a board open when it may belong to such a map.

A board stays with its owner, also when it is closed. Somebody else who sends an old version of a map does not get the runs on it. A maintainer can give a board away by changing `map` in its file.

## What happens to a run

1. The body of the issue is looked for the two fields of the form. Its length is checked first.
2. The map, named with its owner, is one in `maps/`.
3. The replay is unpacked and judged by `judgeRun`, with the hash of the map as it is in the repository now. The time is what playing it gives. No claimed time is read anywhere.
4. Nobody has the same run on the board, and no maintainer took it away. Decoded ticks are compared, not text.
5. It is faster than the run the person has in this list.
6. The person is under the limit of the day.

Then a second job stores it, looks at 4 to 6 once more, and closes the issue. Every answer is one of the sentences in `src/board/board.config.ts`. To try again, edit the issue or open a new one.

| Limit | |
| --- | --- |
| Body of an issue | 65,536 characters |
| Run | 65,000 characters |
| Unpacked | 4 MB, and it stops there |
| Ticks | 230,400 |
| Playing it | 2 minutes, for the step in the workflow |
| Stored for one person | 20 in a day, in UTC, over all maps |

## Rules for the workflows

- Text from an issue or a pull request never goes into a shell, into `run:` or into a path. Scripts read it from the file of the event, or out of git by the number of the object. The owner and the map in an issue are compared with the names that are there, and the names that are there make the path. The other parts of a path are the number of the person, a hash that is made here from the map, and the name of a list.
- The job that reads an issue has `contents: read`. The one with `contents: write` and `issues: write` gets a small file from it and checks its shape again, and that it is for this issue and this person. It never sees the text of the issue. It does carry the replay as text, which can only have letters, digits, `-` and `_`.
- A pull request runs with `pull_request`. The scripts and the package come from `main`, and only the file of the workflow itself comes from the pull request. Its other files are never checked out. They are read out of git by the number of the object, and nothing of them is run. The token can only read.
- All runs and boards wait in one queue. `queue: max` lets 100 of them wait. Without it GitHub cancels all but the newest one that waits.
- A push that comes second is done again on the newest `main`.
- Actions are pinned to a commit. The token is given to one step and is never on the disk.

## What this does not stop

- **Runs by a program**, as said above.
- **A changed copy.** Somebody can take a run from the board, change one turn or wait a tick longer at the start, and send it. It is another run then. The first one keeps its place among runs with as many ticks.
- **A beaten run.** Only the best run of each person is kept, so an older one that is no longer there is not found again.
- **Many accounts, and many bad runs.** The limit of the day counts stored runs of one account. An issue that is turned away costs a minute or two of the queue and is not counted. More than 100 waiting are cancelled by GitHub and get no answer. Editing the issue sends it again. Block the account, or limit who may open issues in the settings of the repository.
- **A false green mark.** A pull request that changes `.github/workflows/maps.yml`, or brings a workflow of its own, can give itself a green mark. It can not write anything with it. Look at the list of files before you merge, and merge nothing that touches more than `maps/` unless you read all of it.
- **A map that somebody else made.** The check knows who sends a map, and whether the same one is there already. It can not know who made it, and a copy with one block moved is another map. Look at it before you merge.
- **A map that changes at that moment.** A run that was judged just before its map was changed goes to the board of the version it was made in, if that board is still open. It is closed right after, with the run on it.
- **A map that is slow.** The time for a tick grows with the square of the solids in one place. The check takes at most 1,000 of them. A moving platform counts as 10, in every place of its way, because one that pushes a player looks at everything there a few times more. With 961 the longest run took about 22 seconds on a laptop, and the maps in `fixtures/maps` have 30 or fewer. A map that a maintainer merges in spite of the check can still use up the 2 minutes, and then the issue stays open.
- **An old green mark.** The check looks at what `main` would be after the merge, but only when a pull request changes, and not again when `main` does. Of two pull requests with the same map, both can be green. When both are merged before "Boards" runs, it says so and fails. If it ran in between, the second map shares the board of the first.

## Updating the game

A board belongs to one version of the physics and the rules. When the board repository moves to a newer version of this package:

1. Change the version in `.github/actions/course/action.yml`. It is the only place.
2. Merge that to `main`. The workflow "Boards" makes a board for each map. Where the hash of a map changed, that is a new [version](#versions-of-a-map) with an empty board. The old one is closed when somebody has a run on it, and deleted when nobody has. No run is deleted.
3. Update the sites too. A site with the old version finds the old board and can not submit to it. A site with the new version finds the new one.

Old runs can not be moved: with other physics the same keys lead somewhere else.

## The package

`cs-movement-course/board` runs in Node and has everything that decides something. The scripts in the board repository read the event, call it, and talk to git and GitHub.

| Function | What it does |
| --- | --- |
| `readIssueEvent`, `judgeIssue` | From the file of an event to a result |
| `resultText`, `readResult` | The result between the two jobs |
| `storeRun` | Writes the run, the person and the board. Can be done again on newer files |
| `takeRunAway` | Takes a run off a board for good |
| `answerFor` | The text for an issue, and whether to close it |
| `readChangeEvent` | From the file of an event to the pull request, and the account that opened it |
| `readBoardState`, `checkChange`, `changeText`, `changeSummary` | What is on `main`, the check of a pull request against it, and what it says |
| `syncBoards` | Makes the boards that are missing or broken, numbers the versions, closes the old boards or deletes the empty ones, and lists what a person has to look at |
| `syncOwners` | Writes down the accounts of new folders |

`npm run e2e:board` builds a site and uses its board in Chromium, with a board from a folder and nothing asked of GitHub. `node tools/board/run.ts ../cs-movement-maps` takes the maps of a real one. The tests of the scripts are in the board repository.
