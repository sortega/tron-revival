# How to play: the card

One screen that tells a newcomer — or somebody who played the original long ago — what
they need before the first round: how to steer, what kills, what the items are. The first
piece of onboarding; item names during play, a tutorial and a narrated demo may follow
(idea list in the conversation of 2026-12-01, not yet in `research/ideas.md`).

Related: [screen-layout.md](./screen-layout.md), [local-and-ai.md](./local-and-ai.md)
(keys), [gamepad.md](./gamepad.md), [touch-controls.md](./touch-controls.md).

## Where it is

A **HOW TO PLAY** button in three places, all opening the same card:

- the main menu, under LOCAL GAME and NETWORK GAME;
- the local set-up, beside the title;
- the network lobby, beside the title — where a friend who opened a link on a phone
  arrives, and waits.

It is a dialog over the screen it was opened from, which stays as it was underneath (a
room is not left, a set-up is not lost). ✕, the Escape key or a click outside closes it.
It is not shown by itself, not even the first time.

## What it says

In this order, short enough to read in a minute; in the player's language, like the rest of the
interface ([i18n.md](./i18n.md)).

1. **The game** — three lines: you never stop and you leave a trail; touching any trail
   or wall kills, your own trail included; the last one standing wins the round. The
   edges of the arena are open: leave on one side, come back on the other.
2. **Controls** — turn left, turn right, action. The keys for one player
   (← → or A D; Space, ↑ or W), for several at one keyboard (the four schemes), on a
   phone (the buttons on screen) and with a gamepad (stick or d-pad; any button).
   Action fires the weapon you hold and, between rounds, says you are ready.
3. **Items** — the heart of the card. Two groups, told apart by shape as in the game:
   - **Round: they work by themselves** the moment you drive over them;
   - **Square: weapons**, kept until used up; fire with action. Picking up another
     replaces the one you had.
   Every item of the game with its icon (from the sprite sheet, twice its size), its name
   and one line on what it does, with how long it lasts or how many shots it has — taken
   from the item definitions, so the card cannot disagree with the game. The mystery
   item is drawn exactly like *Swap* (the triangle with a question mark), so the two are
   **one entry**, "Swap or mystery", under that icon, shown once: everybody swaps places,
   or it is any other item in disguise.
4. **The arena** — portals (in one, out the other), with a portal drawn beside the line
   (first frame of its animation, at its size in the game), and that some levels have
   their own dangers (doors, guns, a hand).
5. **Rounds** — everybody presses action to start the next one; in teams the score is the
   team's; crashing into your own trail is a dumb death (*muerte ridícula*), counted in
   the DD (MR) column.

The line of each item is written for somebody who has never seen it, and says the one
thing worth knowing ("avoid it", "do not fire it at a wall in front of you").

## Layout

- A panel at most 46 rem wide, centred, scrolling inside itself when it is taller than
  the window; the title and ✕ stay in view at the top.
- Items in two columns on a desktop, one on a phone; nothing wider than the screen at
  360 px.
- The same look as the other screens (`ui-panel`, monospace, cyan headings).

## Implementation

- `src/game/howToPlay.ts` — no DOM: the name and the line of each item by sprite name
  (the texts themselves are in `src/locales`, `item.<sprite>` and `item.<sprite>.line`), and
  `itemEntries()` joining them with `AUTOMATIC_ITEMS` / `WEAPON_ITEMS` (name, duration or
  ammunition).
- `src/screens/HowToPlay.ts` — `showHowToPlay()` builds the dialog on `document.body` and
  loads the sprite sheet's JSON once for the icons (CSS background positions).
- Styles in `screens.css`.

## Validation

- Unit (`tests/how-to-play.test.ts`): every item the game can spawn has a line, and there
  is no line for an item that does not exist; durations and ammunition come out right.
- Browser (`tests/e2e/menu.e2e.mjs`): the button opens the card from the menu, the local
  set-up and (in `network.e2e.mjs`) the lobby without leaving them; all the items are
  there with an icon, the mystery is told once and the portal is drawn; Escape and ✕ close it; on a phone it fits the width and scrolls.
