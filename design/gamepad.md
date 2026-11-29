# Gamepads

How a game controller steers. The modern equivalent of the original's mouse for player 4
(gap G20 in [research/gap-analysis.md](./research/gap-analysis.md), idea F4 in
[research/ideas.md](./research/ideas.md)): up to four pads on one laptop or a TV.

Related: [local-and-ai.md](./local-and-ai.md) (keyboard schemes, who plays on this
machine), [touch-controls.md](./touch-controls.md).

## Scope

- A pad steers and presses action **in the game** (playing, readying up, speeding up).
- A pad is always **in addition to** the keys (and the touch controls) of the player it
  drives: nothing has to be chosen, a connected pad just works.
- Not in scope: moving through the menus, the local set-up and the lobby with a pad;
  remapping buttons.

## Mapping

For pads the browser reports with the `standard` mapping (Xbox, PlayStation, Switch Pro and
most others in Chrome, Firefox and Safari):

| Control | Does |
|---------|------|
| Left stick, horizontal | Turn, **proportional** (below) |
| D-pad ← / → | Turn at full rate, like a key |
| LB / RB (shoulders) | Turn left / right at full rate |
| A, B, X, Y (any face button) | Action |
| LT / RT (triggers) | Action |

Both sides of a digital pair at once = straight. A digital turn wins over the stick.

**The stick.** `steer` is already a number in [-1, 1] (turn of `steer × 4°` per pixel-step),
so the stick is analog:

```
|x| ≤ 0.25          → 0                       (dead zone: worn sticks do not rest at 0)
0.25 < |x| < 0.85   → (|x| − 0.25) / 0.6      (linear)
|x| ≥ 0.85          → 1                       (full lock before the rim)
```

with the sign of `x`. Unlike the old touch stick (`(travel)^2.5`, see the audit in
touch-controls.md) the curve is linear and reaches full rate early, so a pad never turns
slower than a key when pushed, and can turn more gently when wanted. That is an advantage
over the keyboard, as touch `STICK` already is; accepted.

A trigger counts as pressed from a value of 0.3 (`GamepadButton.pressed` is not reliable
for analog triggers in every browser).

**Other pads** (`mapping` is not `standard`: old or exotic hardware, where button numbers
mean nothing certain): axis 0 turns, with the same curve, and buttons 0–3 are action.

Under *Control Reversal* the simulation negates `steer` as for any other input.

## Which pad drives which player

A pad is known by its place in the browser's list (`Gamepad.index`), shown from 1:
`pad 1`, `pad 2`… The number stays with the pad for as long as it is connected.

**By default** nothing has to be chosen:

| Humans on this machine | Pads |
|------------------------|------|
| One (network games, one human + bots) | **Every** connected pad drives them: whichever is picked up works |
| Several (local game) | Each pad, in order, goes to the first human (in slot order) who has none yet. Pads beyond the humans are spare and do nothing |
| None (watching) | Action on any pad counts as "space" for speeding up |

**By hand**, in the local set-up (below), a pad can be given to a particular human, or to
nobody. A choice holds for that pad; the pads without a choice are dealt as above among
the humans that got none by choice. A human can hold several pads. A choice for a slot
that is not human (any more) counts as no choice.

Each human keeps their keyboard scheme, so two people with one pad play pad + keys, and
four pads make a four-player couch game with nobody at the keyboard. On a touch device the
on-screen controls still drive the first human; pads add further ones.

A browser only reveals a pad after a button is pressed on it while the page is in front
(a privacy rule of the Gamepad API). The numbers are therefore usually the order in
which people first pressed a button.

A pad that shows up in the middle of a game is dealt by the same rules; unplugging one
leaves its player with the keys and moves no other pad.

## What the player sees

### Local set-up: pads as icons to drag

- Every connected pad is a chip, `🎮 1`, shown in the row of the human it drives, after
  the keys. Spare pads sit in a tray under the players (`Spare gamepads:`), which otherwise says
  `Gamepads: press a button on a pad to use it` (no pads) or `Gamepads: drag a pad onto a
  player` (all in use).
- **Drag** a chip onto a human row to give that pad to that player; onto the tray to give
  it to nobody. Rows of bots and empty slots take no pads. While dragging, the places
  that take the pad are outlined.
- **Click or tap** a chip (touch screens have no drag and drop): it moves to the next
  human, after the last one to the tray, and round again.
- **Which pad is which**: a chip blinks (green, about three times a second) while any
  button of its pad is held or its stick is pushed, and for 0.7 s after, so that a tap
  is seen. The tooltip is the name the pad gives itself.
- The choices are remembered with the rest of the set-up (`localStorage`), by pad number.
  They are passed to the game as `GameConfig.padChoices`.

### In the game

- **Countdown sign** ("Finding yourself", local-and-ai.md): a line `PAD N` (`PAD` for a
  lone human, `PAD 1+3` for several) under the keys, when that pad is connected. It is
  shown on touch layouts too, where the keys are not.
- **Controls hint** below the game: the same, as `· pad N`.
- **Rumble**: when a player steered on this machine dies, their pad shakes for 250 ms
  (where the pad and the browser can: `vibrationActuator`, `dual-rumble`).

## Implementation

- `src/game/input/gamepad.ts` — no DOM: `padInput(pad)` (mapping and curve),
  `assignPads(humans, pads, choices)` (who gets which), `padLabel(...)`.
- `InputManager` polls `navigator.getGamepads()` on every `getInputs()` (once per tick; the
  API has no events for buttons) and merges: keys win for steering when they turn, action
  is the OR of all sources. A missing or forbidden API (insecure context, permissions
  policy) counts as no pads.
- `TronGame`: rumble on the deaths of the frame, labels on `gamepadconnected` /
  `gamepaddisconnected`, any pad's action for a watcher's speed-up.
- Nothing changes in the simulation, the wire format, prediction or bots: a pad produces
  the same `TronInput`.

## Validation

- Unit tests (`tests/gamepad.test.ts`) with fake pads: dead zone, curve and full lock;
  d-pad and shoulders; both sides = straight; digital wins over the stick; face buttons
  and triggers; the fallback for non-standard pads; pad assignment for one, several and no
  humans, with gaps in the list, with choices (a player, nobody, a slot that is not human).
- Browser test (`tests/e2e/gamepad.e2e.mjs`, a fake `navigator.getGamepads`): in a
  two-human local game each pad readies and turns its own player and not the other, half
  stick turns slower than full stick, the set-up and the game name the pads; dragging a
  chip to the other player, and clicking it, changes who the pad steers; a chip blinks
  while its pad is pressed, and stops after.
- By hand with a real pad: feel of the dead zone and of the curve, rumble.
