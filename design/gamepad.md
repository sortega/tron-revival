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

Pads are taken in the browser's order (`Gamepad.index`), skipping the disconnected.

| Humans on this machine | Pads |
|------------------------|------|
| One (network games, one human + bots) | **Every** connected pad drives them: whichever is picked up works |
| Several (local game) | The n-th pad drives the n-th human, in slot order. Pads beyond the humans do nothing |
| None (watching) | Action on any pad counts as "space" for speeding up |

Each human keeps their keyboard scheme, so two people with one pad play pad + keys, and
four pads make a four-player couch game with nobody at the keyboard. On a touch device the
on-screen controls still drive the first human; pads add further ones.

Who gets which pad is shown, not chosen: to swap, swap the slots in the set-up (or the pads
in the hands).

A browser only reveals a pad after a button is pressed on it while the page is in front
(a privacy rule of the Gamepad API). The order above is therefore usually the order in
which people first pressed a button.

## What the player sees

- **Local set-up**: under the players, `Gamepads: press a button on a pad to use it` until
  one shows up, then `Gamepads: N connected`. A human row adds `or pad N` to its keys
  (`or pad` when there is one human). Updated when pads come and go.
- **Countdown sign** ("Finding yourself", local-and-ai.md): a line `PAD N` (`PAD` for a
  lone human) under the keys, when that pad is connected. It is shown on touch layouts
  too, where the keys are not.
- **Controls hint** below the game: the same, as `· pad N`.
- **Rumble**: when a player steered on this machine dies, their pad shakes for 250 ms
  (where the pad and the browser can: `vibrationActuator`, `dual-rumble`).

Unplugging a pad in the middle of a game leaves the player with the keys; the later pads
move up one place (the browser frees the index). Plugging it back restores the order.

## Implementation

- `src/game/input/gamepad.ts` — no DOM: `padInput(pad)` (mapping and curve),
  `padsOf(humanIndex, humanCount, pads)` (who gets which), `padLabel(...)`.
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
  humans, with gaps in the list.
- Browser test (`tests/e2e/gamepad.e2e.mjs`, a fake `navigator.getGamepads`): in a
  two-human local game each pad readies and turns its own player and not the other, half
  stick turns slower than full stick, the set-up and the countdown name the pads.
- By hand with a real pad: feel of the dead zone and of the curve, rumble.
