# How it looks

For everybody who changes the game, the editor or a page around them. The numbers are in [`src/client/tokens.css`](../src/client/tokens.css).

The maps are grey, drawn with thin lines. What lies over them is paper with ink on it. No gradients, no glass, no glow.

What is drawn over the game while somebody plays has a look of its own, glass with blue keys. It is in [`src/client/hud.css`](../src/client/hud.css), and these rules are not for it.

## What a player has to see at once

1. **What can I press?** Only what can be pressed has an edge (`--cs-edge`) and a radius of 4. Text that does nothing never looks like a button.
2. **What do I press now?** One button on a screen is blue: the next step. A second blue one takes the meaning away from the first.
3. **What is on?** What is chosen or switched on is black. Blue never means "on".
4. **What did that do?** Every press changes something in sight at once. What takes longer says so where it was pressed.
5. **What can go wrong?** A button that can not work yet is off, and the reason stands beside it. What can not be undone asks first.

A thing has one name everywhere, and it is the word a player would use. Buttons say what they do: "Play from here", not "From here". Things that belong together are close to each other, and what acts on something stands beside it.

## Room

Take 4, 8, 12, 16, 24, 32 or 48.

| Between | Take |
| --- | --- |
| A thing and its label, buttons of one group | 4 or 8 |
| The edge of a small box and what is in it, rows of a form | 12 |
| The edge of a panel and what is in it, panels beside each other, a panel and the edge of the window | 16 |
| Parts of a panel | 24 |
| Parts of a page | 48 |

The space around a group is larger than the space in it. The room inside a panel is the same on all four sides.

## Lines, corners and shadows

- One width: 1px. `--cs-line` between rows and around panels, `--cs-edge` around what can be pressed or typed into.
- Two radii: 4 for controls, 8 for panels. Something small in a corner of a panel does not get a third.
- A line or a space separates, not both, and never a box in a box in a box.
- A shadow (`--cs-float`) only on what lies over something else and goes away again: menus, dialogs, messages.
- The focus is an outline of 2px in ink with 2px of room, and only comes with the keyboard (`:focus-visible`).

## Controls

| Height | For |
| --- | --- |
| 28 | Where many are in sight: the editor, and the rows of a list |
| 36 | Everywhere else |
| 48 | The one blue button, and everything for a thumb |

Give a control its height, centre what is in it and add `padding-bottom: var(--cs-lift)`. Do not push text into place with uneven padding. Several choices of which one is on share one frame, without room between them.

## Text

Barlow Condensed, 500, and 600 for what is important. Sizes: 14 for notes, 16 for text, 18 in controls, 24 for headings, 48 for a title. Only the clock and the speed are larger than their neighbours need. Numbers that change have `tabular-nums`. Colour is never the only sign: ahead and behind also have a plus or a minus.

## The check

`npm test` reads the CSS and fails on a size in `padding`, `margin`, `gap`, `border-radius`, `font-size` or `box-shadow`, or a colour, that is not one of the tokens. [`tools/design/design.config.ts`](../tools/design/design.config.ts) has the list of files, and the exceptions with their reasons.
